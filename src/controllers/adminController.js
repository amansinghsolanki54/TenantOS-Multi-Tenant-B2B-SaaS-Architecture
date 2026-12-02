import mongoose from 'mongoose';
import {
  PLAN_CATALOG,
  PLAN_IDS,
  TENANT_STATUSES,
  USER_ROLES,
  USER_STATUSES,
} from '../config/plans.js';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { AppError } from '../utils/AppError.js';
import { recordActivity } from '../utils/auditLogger.js';
import {
  buildPaginationMeta,
  escapeRegex,
  parsePagination,
} from '../utils/pagination.js';
import {
  isValidEmail,
  isValidHexColor,
  isValidObjectId,
  isValidSlug,
  sanitizeTenant,
  sanitizeUser,
  validatePasswordStrength,
} from '../middleware/validate.js';

function slugifyName(name) {
  return String(name)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
}

export async function getPlatformOverview(_req, res, next) {
  try {
    const [
      totalTenants,
      activeTenants,
      trialTenants,
      suspendedTenants,
      totalUsers,
      activeUsers,
      totalProjects,
      planBreakdownRaw,
      recentLogs,
      topTenantsRaw,
    ] = await Promise.all([
      Tenant.countDocuments(),
      Tenant.countDocuments({ status: 'active' }),
      Tenant.countDocuments({ status: 'trial' }),
      Tenant.countDocuments({ status: 'suspended' }),
      User.countDocuments(),
      User.countDocuments({ status: 'active' }),
      Project.countDocuments(),
      Tenant.aggregate([
        { $group: { _id: '$plan', count: { $sum: 1 } } },
      ]),
      ActivityLog.find({})
        .sort({ createdAt: -1 })
        .limit(8)
        .populate('tenantId', 'name slug')
        .lean(),
      User.aggregate([
        { $match: { tenantId: { $ne: null } } },
        { $group: { _id: '$tenantId', userCount: { $sum: 1 } } },
        { $sort: { userCount: -1 } },
        { $limit: 5 },
        {
          $lookup: {
            from: 'tenants',
            localField: '_id',
            foreignField: '_id',
            as: 'tenant',
          },
        },
        { $unwind: '$tenant' },
        {
          $project: {
            id: { $toString: '$_id' },
            name: '$tenant.name',
            slug: '$tenant.slug',
            plan: '$tenant.plan',
            status: '$tenant.status',
            maxUsers: '$tenant.maxUsers',
            userCount: 1,
          },
        },
      ]),
    ]);

    const planDistribution = { starter: 0, growth: 0, enterprise: 0 };
    let estimatedMrr = 0;

    for (const row of planBreakdownRaw) {
      if (PLAN_CATALOG[row._id]) {
        planDistribution[row._id] = row.count;
        estimatedMrr += row.count * PLAN_CATALOG[row._id].monthlyPrice;
      }
    }

    return res.status(200).json({
      success: true,
      data: {
        metrics: {
          totalTenants,
          activeTenants,
          trialTenants,
          suspendedTenants,
          totalUsers,
          activeUsers,
          totalProjects,
          estimatedMrr,
        },
        planDistribution,
        topTenants: topTenantsRaw,
        recentActivity: recentLogs.map((log) => ({
          id: String(log._id),
          action: log.action,
          summary: log.summary,
          actorName: log.actorName,
          actorRole: log.actorRole,
          tenantName: log.tenantId?.name || 'Platform',
          createdAt: log.createdAt,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function listTenants(req, res, next) {
  try {
    const { page, limit, skip, search } = parsePagination(req.query, { defaultLimit: 8 });
    const filter = {};

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: rx }, { slug: rx }, { industry: rx }];
    }

    if (TENANT_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }

    if (PLAN_IDS.includes(req.query.plan)) {
      filter.plan = req.query.plan;
    }

    const [total, tenants] = await Promise.all([
      Tenant.countDocuments(filter),
      Tenant.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    const tenantIds = tenants.map((t) => t._id);
    const [userCountsRaw, projectCountsRaw] = tenantIds.length
      ? await Promise.all([
          User.aggregate([
            { $match: { tenantId: { $in: tenantIds } } },
            { $group: { _id: '$tenantId', count: { $sum: 1 } } },
          ]),
          Project.aggregate([
            { $match: { tenantId: { $in: tenantIds } } },
            { $group: { _id: '$tenantId', count: { $sum: 1 } } },
          ]),
        ])
      : [[], []];

    const userCountMap = new Map(userCountsRaw.map((r) => [String(r._id), r.count]));
    const projectCountMap = new Map(projectCountsRaw.map((r) => [String(r._id), r.count]));

    const items = tenants.map((tenant) => ({
      ...sanitizeTenant(tenant),
      userCount: userCountMap.get(String(tenant._id)) || 0,
      projectCount: projectCountMap.get(String(tenant._id)) || 0,
    }));

    return res.status(200).json({
      success: true,
      data: {
        items,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createTenant(req, res, next) {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const rawSlug = typeof req.body?.slug === 'string' ? req.body.slug.trim().toLowerCase() : '';
    const slug = rawSlug || slugifyName(name);
    const industry =
      typeof req.body?.industry === 'string' && req.body.industry.trim()
        ? req.body.industry.trim()
        : 'Technology';
    const plan = PLAN_IDS.includes(req.body?.plan) ? req.body.plan : 'starter';
    const status = TENANT_STATUSES.includes(req.body?.status) ? req.body.status : 'active';

    if (name.length < 2 || name.length > 80) {
      return next(new AppError('Company name must be between 2 and 80 characters.', 400));
    }

    if (!isValidSlug(slug) || slug.length < 2) {
      return next(
        new AppError(
          'Slug must be at least 2 characters and contain only lowercase letters, numbers, and hyphens.',
          400
        )
      );
    }

    const existingSlug = await Tenant.findOne({ slug }).lean();
    if (existingSlug) {
      return next(new AppError(`A company with slug "${slug}" already exists.`, 409));
    }

    // Optional initial company admin bootstrap
    const adminName =
      typeof req.body?.adminName === 'string' ? req.body.adminName.trim() : '';
    const adminEmail =
      typeof req.body?.adminEmail === 'string' ? req.body.adminEmail.trim().toLowerCase() : '';
    const adminPassword =
      typeof req.body?.adminPassword === 'string' ? req.body.adminPassword : '';

    const hasAnyAdminField = Boolean(adminName || adminEmail || adminPassword);
    if (hasAnyAdminField) {
      if (adminName.length < 2) {
        return next(new AppError('Initial admin name must be at least 2 characters.', 400));
      }
      if (!isValidEmail(adminEmail)) {
        return next(new AppError('Initial admin email is invalid.', 400));
      }
      const passwordErr = validatePasswordStrength(adminPassword);
      if (passwordErr) {
        return next(new AppError(`Initial admin password: ${passwordErr}`, 400));
      }
      const existingEmail = await User.findOne({ email: adminEmail }).lean();
      if (existingEmail) {
        return next(new AppError('A user with the initial admin email already exists.', 409));
      }
    }

    const requestedMaxUsers = Number.parseInt(req.body?.maxUsers, 10);
    const maxUsers =
      !Number.isNaN(requestedMaxUsers) && requestedMaxUsers >= 1
        ? requestedMaxUsers
        : PLAN_CATALOG[plan].maxUsers;

    const tenant = await Tenant.create({
      name,
      slug,
      industry,
      plan,
      status,
      maxUsers,
      settings: {
        supportEmail: adminEmail || `ops@${slug}.io`,
      },
    });

    let createdAdmin = null;
    if (hasAnyAdminField) {
      try {
        const passwordHash = await User.hashPassword(adminPassword);
        createdAdmin = await User.create({
          name: adminName,
          email: adminEmail,
          passwordHash,
          role: 'company_admin',
          tenantId: tenant._id,
          jobTitle: 'Company Administrator',
          status: 'active',
        });
      } catch (adminErr) {
        await Tenant.deleteOne({ _id: tenant._id });
        return next(adminErr);
      }
    }

    await recordActivity({
      tenantId: tenant._id,
      actor: req.auth.user,
      action: 'TENANT_CREATED',
      targetType: 'tenant',
      targetId: tenant._id,
      summary: `Created organization "${tenant.name}" (${tenant.plan} plan).`,
      req,
    });

    return res.status(201).json({
      success: true,
      message: 'Organization created successfully.',
      data: {
        tenant: {
          ...sanitizeTenant(tenant),
          userCount: createdAdmin ? 1 : 0,
          projectCount: 0,
        },
        adminUser: createdAdmin ? sanitizeUser(createdAdmin) : null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateTenant(req, res, next) {
  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) {
      return next(new AppError('Organization not found.', 404));
    }

    const previousStatus = tenant.status;
    const previousPlan = tenant.plan;

    if (typeof req.body?.name === 'string') {
      const name = req.body.name.trim();
      if (name.length < 2 || name.length > 80) {
        return next(new AppError('Company name must be between 2 and 80 characters.', 400));
      }
      tenant.name = name;
    }

    if (typeof req.body?.slug === 'string') {
      const slug = req.body.slug.trim().toLowerCase();
      if (!isValidSlug(slug) || slug.length < 2) {
        return next(new AppError('Invalid company slug format.', 400));
      }
      if (slug !== tenant.slug) {
        const dup = await Tenant.findOne({ slug, _id: { $ne: tenant._id } }).lean();
        if (dup) {
          return next(new AppError(`Slug "${slug}" is already in use.`, 409));
        }
        tenant.slug = slug;
      }
    }

    if (typeof req.body?.industry === 'string' && req.body.industry.trim()) {
      tenant.industry = req.body.industry.trim().slice(0, 60);
    }

    if (req.body?.plan !== undefined) {
      if (!PLAN_IDS.includes(req.body.plan)) {
        return next(new AppError('Plan must be starter, growth, or enterprise.', 400));
      }
      tenant.plan = req.body.plan;
      if (req.body.maxUsers === undefined && req.body.plan !== previousPlan) {
        tenant.maxUsers = PLAN_CATALOG[req.body.plan].maxUsers;
      }
    }

    if (req.body?.status !== undefined) {
      if (!TENANT_STATUSES.includes(req.body.status)) {
        return next(new AppError('Status must be active, trial, or suspended.', 400));
      }
      tenant.status = req.body.status;
    }

    if (req.body?.maxUsers !== undefined) {
      const maxUsers = Number.parseInt(req.body.maxUsers, 10);
      if (Number.isNaN(maxUsers) || maxUsers < 1 || maxUsers > 10000) {
        return next(new AppError('maxUsers must be a number between 1 and 10000.', 400));
      }
      const currentUsers = await User.countDocuments({ tenantId: tenant._id });
      if (maxUsers < currentUsers) {
        return next(
          new AppError(
            `Cannot lower seat limit to ${maxUsers}; organization currently has ${currentUsers} users.`,
            400
          )
        );
      }
      tenant.maxUsers = maxUsers;
    }

    if (req.body?.settings && typeof req.body.settings === 'object') {
      if (typeof req.body.settings.timezone === 'string' && req.body.settings.timezone.trim()) {
        tenant.settings.timezone = req.body.settings.timezone.trim().slice(0, 60);
      }
      if (typeof req.body.settings.supportEmail === 'string') {
        if (!isValidEmail(req.body.settings.supportEmail)) {
          return next(new AppError('Invalid support email address.', 400));
        }
        tenant.settings.supportEmail = req.body.settings.supportEmail.trim().toLowerCase();
      }
      if (typeof req.body.settings.brandColor === 'string') {
        if (!isValidHexColor(req.body.settings.brandColor)) {
          return next(new AppError('Brand color must be a valid hex code.', 400));
        }
        tenant.settings.brandColor = req.body.settings.brandColor.trim();
      }
    }

    await tenant.save();

    const action =
      tenant.status !== previousStatus ? 'TENANT_STATUS_CHANGED' : 'TENANT_UPDATED';

    await recordActivity({
      tenantId: tenant._id,
      actor: req.auth.user,
      action,
      targetType: 'tenant',
      targetId: tenant._id,
      summary:
        action === 'TENANT_STATUS_CHANGED'
          ? `Changed "${tenant.name}" status from ${previousStatus} to ${tenant.status}.`
          : `Updated organization "${tenant.name}".`,
      req,
    });

    const [userCount, projectCount] = await Promise.all([
      User.countDocuments({ tenantId: tenant._id }),
      Project.countDocuments({ tenantId: tenant._id }),
    ]);

    return res.status(200).json({
      success: true,
      message: 'Organization updated successfully.',
      data: {
        tenant: {
          ...sanitizeTenant(tenant),
          userCount,
          projectCount,
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteTenant(req, res, next) {
  try {
    const tenant = await Tenant.findById(req.params.id);
    if (!tenant) {
      return next(new AppError('Organization not found.', 404));
    }

    const tenantName = tenant.name;
    const tenantId = tenant._id;

    await Promise.all([
      Project.deleteMany({ tenantId }),
      User.deleteMany({ tenantId }),
      ActivityLog.deleteMany({ tenantId }),
      Tenant.deleteOne({ _id: tenantId }),
    ]);

    await recordActivity({
      tenantId: null,
      actor: req.auth.user,
      action: 'TENANT_DELETED',
      targetType: 'tenant',
      targetId: tenantId,
      summary: `Deleted organization "${tenantName}" and all associated workspace data.`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Organization "${tenantName}" and all related records have been deleted.`,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listAllUsers(req, res, next) {
  try {
    const { page, limit, skip, search } = parsePagination(req.query, { defaultLimit: 8 });
    const filter = {};

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { jobTitle: rx }];
    }

    if (USER_ROLES.includes(req.query.role)) {
      filter.role = req.query.role;
    }

    if (USER_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }

    if (req.query.tenantId === 'platform') {
      filter.tenantId = null;
    } else if (req.query.tenantId && isValidObjectId(req.query.tenantId)) {
      filter.tenantId = new mongoose.Types.ObjectId(req.query.tenantId);
    }

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter)
        .populate('tenantId', 'name slug status')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const items = users.map((u) => ({
      ...sanitizeUser({
        ...u,
        tenantId: u.tenantId?._id || u.tenantId || null,
      }),
      tenantName: u.tenantId?.name || (u.role === 'super_admin' ? 'Platform' : 'Unknown'),
      tenantStatus: u.tenantId?.status || null,
    }));

    return res.status(200).json({
      success: true,
      data: {
        items,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createPlatformUser(req, res, next) {
  try {
    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = USER_ROLES.includes(req.body?.role) ? req.body.role : 'employee';
    const status = USER_STATUSES.includes(req.body?.status) ? req.body.status : 'active';
    const jobTitle =
      typeof req.body?.jobTitle === 'string' && req.body.jobTitle.trim()
        ? req.body.jobTitle.trim().slice(0, 60)
        : 'Team Member';

    if (name.length < 2 || name.length > 80) {
      return next(new AppError('Name must be between 2 and 80 characters.', 400));
    }
    if (!isValidEmail(email)) {
      return next(new AppError('Please enter a valid email address.', 400));
    }
    const passwordErr = validatePasswordStrength(password);
    if (passwordErr) {
      return next(new AppError(passwordErr, 400));
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return next(new AppError('A user with this email already exists.', 409));
    }

    let tenant = null;
    if (role !== 'super_admin') {
      const tenantId = req.body?.tenantId;
      if (!isValidObjectId(tenantId)) {
        return next(new AppError('A valid organization must be selected for this role.', 400));
      }
      tenant = await Tenant.findById(tenantId).lean();
      if (!tenant) {
        return next(new AppError('Selected organization was not found.', 404));
      }
      const userCount = await User.countDocuments({ tenantId: tenant._id });
      if (userCount >= tenant.maxUsers) {
        return next(
          new AppError(
            `${tenant.name} has reached its maximum seat limit (${tenant.maxUsers}).`,
            400
          )
        );
      }
    }

    const passwordHash = await User.hashPassword(password);
    const created = await User.create({
      name,
      email,
      passwordHash,
      role,
      tenantId: tenant ? tenant._id : null,
      jobTitle,
      status,
    });

    await recordActivity({
      tenantId: tenant ? tenant._id : null,
      actor: req.auth.user,
      action: 'USER_CREATED',
      targetType: 'user',
      targetId: created._id,
      summary: `Created ${role.replace('_', ' ')} account for ${created.name} (${created.email}).`,
      req,
    });

    return res.status(201).json({
      success: true,
      message: 'User created successfully.',
      data: {
        user: {
          ...sanitizeUser(created),
          tenantName: tenant ? tenant.name : 'Platform',
        },
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updatePlatformUser(req, res, next) {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    const isSelf = String(user._id) === req.auth.userId;

    if (typeof req.body?.name === 'string') {
      const name = req.body.name.trim();
      if (name.length < 2 || name.length > 80) {
        return next(new AppError('Name must be between 2 and 80 characters.', 400));
      }
      user.name = name;
    }

    if (typeof req.body?.jobTitle === 'string' && req.body.jobTitle.trim()) {
      user.jobTitle = req.body.jobTitle.trim().slice(0, 60);
    }

    if (req.body?.status !== undefined) {
      if (!USER_STATUSES.includes(req.body.status)) {
        return next(new AppError('Invalid user status.', 400));
      }
      if (isSelf && req.body.status !== 'active') {
        return next(new AppError('You cannot disable your own account.', 400));
      }
      user.status = req.body.status;
    }

    if (req.body?.role !== undefined) {
      if (!USER_ROLES.includes(req.body.role)) {
        return next(new AppError('Invalid user role.', 400));
      }
      if (isSelf && req.body.role !== 'super_admin') {
        return next(new AppError('You cannot demote your own Super Admin role.', 400));
      }
      user.role = req.body.role;
    }

    if (user.role === 'super_admin') {
      user.tenantId = null;
    } else if (req.body?.tenantId !== undefined) {
      if (!isValidObjectId(req.body.tenantId)) {
        return next(new AppError('Valid tenantId is required for non-super-admin users.', 400));
      }
      const tenant = await Tenant.findById(req.body.tenantId).lean();
      if (!tenant) {
        return next(new AppError('Selected organization was not found.', 404));
      }
      user.tenantId = tenant._id;
    } else if (!user.tenantId) {
      return next(new AppError('Organization is required for company roles.', 400));
    }

    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      const passwordErr = validatePasswordStrength(req.body.password);
      if (passwordErr) {
        return next(new AppError(passwordErr, 400));
      }
      user.passwordHash = await User.hashPassword(req.body.password);
    }

    await user.save();

    await recordActivity({
      tenantId: user.tenantId || null,
      actor: req.auth.user,
      action: 'USER_UPDATED',
      targetType: 'user',
      targetId: user._id,
      summary: `Updated user ${user.name} (${user.role}).`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'User updated successfully.',
      data: { user: sanitizeUser(user) },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deletePlatformUser(req, res, next) {
  try {
    if (req.params.id === req.auth.userId) {
      return next(new AppError('You cannot delete your own account.', 400));
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return next(new AppError('User not found.', 404));
    }

    const userName = user.name;
    const userEmail = user.email;
    const userTenantId = user.tenantId || null;

    await User.deleteOne({ _id: user._id });

    await recordActivity({
      tenantId: userTenantId,
      actor: req.auth.user,
      action: 'USER_DELETED',
      targetType: 'user',
      targetId: user._id,
      summary: `Deleted user ${userName} (${userEmail}).`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `User "${userName}" deleted successfully.`,
    });
  } catch (err) {
    return next(err);
  }
}

export async function listPlatformLogs(req, res, next) {
  try {
    const { page, limit, skip, search } = parsePagination(req.query, { defaultLimit: 12 });
    const filter = {};

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { summary: rx },
        { actorName: rx },
        { actorEmail: rx },
        { action: rx },
      ];
    }

    if (USER_ROLES.includes(req.query.actorRole)) {
      filter.actorRole = req.query.actorRole;
    }

    if (req.query.tenantId === 'platform') {
      filter.tenantId = null;
    } else if (req.query.tenantId && isValidObjectId(req.query.tenantId)) {
      filter.tenantId = new mongoose.Types.ObjectId(req.query.tenantId);
    }

    const [total, logs] = await Promise.all([
      ActivityLog.countDocuments(filter),
      ActivityLog.find(filter)
        .populate('tenantId', 'name slug')
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    const items = logs.map((log) => ({
      id: String(log._id),
      action: log.action,
      targetType: log.targetType,
      summary: log.summary,
      actorName: log.actorName,
      actorEmail: log.actorEmail,
      actorRole: log.actorRole,
      tenantName: log.tenantId?.name || 'Platform',
      createdAt: log.createdAt,
    }));

    return res.status(200).json({
      success: true,
      data: {
        items,
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}
