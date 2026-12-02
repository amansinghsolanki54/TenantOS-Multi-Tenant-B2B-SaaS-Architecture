import { USER_STATUSES } from '../config/plans.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { recordActivity } from '../utils/auditLogger.js';
import {
  buildPaginationMeta,
  escapeRegex,
  parsePagination,
} from '../utils/pagination.js';
import {
  isValidEmail,
  sanitizeUser,
  validatePasswordStrength,
} from '../middleware/validate.js';

const COMPANY_ROLES = ['company_admin', 'employee'];

export async function listCompanyUsers(req, res, next) {
  try {
    const { page, limit, skip, search } = parsePagination(req.query, { defaultLimit: 8 });
    // Strict tenant isolation: always enforce req.auth.tenantId
    const filter = { tenantId: req.auth.tenantId };

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: rx }, { email: rx }, { jobTitle: rx }];
    }

    if (COMPANY_ROLES.includes(req.query.role)) {
      filter.role = req.query.role;
    }

    if (USER_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const [total, users] = await Promise.all([
      User.countDocuments(filter),
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        items: users.map(sanitizeUser),
        seatInfo: {
          used: await User.countDocuments({ tenantId: req.auth.tenantId }),
          maxUsers: req.auth.tenant.maxUsers,
        },
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createCompanyUser(req, res, next) {
  try {
    if (req.body?.role === 'super_admin') {
      return next(new AppError('Company Admins cannot create Super Admin accounts.', 403));
    }

    const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const role = COMPANY_ROLES.includes(req.body?.role) ? req.body.role : 'employee';
    const status = USER_STATUSES.includes(req.body?.status) ? req.body.status : 'active';
    const jobTitle =
      typeof req.body?.jobTitle === 'string' && req.body.jobTitle.trim()
        ? req.body.jobTitle.trim().slice(0, 60)
        : 'Team Member';

    if (name.length < 2 || name.length > 80) {
      return next(new AppError('Full name must be between 2 and 80 characters.', 400));
    }
    if (!isValidEmail(email)) {
      return next(new AppError('Please provide a valid email address.', 400));
    }
    const passwordErr = validatePasswordStrength(password);
    if (passwordErr) {
      return next(new AppError(passwordErr, 400));
    }

    const currentSeatCount = await User.countDocuments({ tenantId: req.auth.tenantId });
    if (currentSeatCount >= req.auth.tenant.maxUsers) {
      return next(
        new AppError(
          `Seat limit reached (${currentSeatCount}/${req.auth.tenant.maxUsers}). Upgrade your subscription plan to add more users.`,
          400
        )
      );
    }

    const existing = await User.findOne({ email }).lean();
    if (existing) {
      return next(new AppError('A user with this email address already exists.', 409));
    }

    const passwordHash = await User.hashPassword(password);
    const created = await User.create({
      name,
      email,
      passwordHash,
      role,
      // Server-derived tenantId ONLY
      tenantId: req.auth.tenantId,
      jobTitle,
      status,
    });

    await recordActivity({
      tenantId: req.auth.tenantId,
      actor: req.auth.user,
      action: 'COMPANY_USER_CREATED',
      targetType: 'user',
      targetId: created._id,
      summary: `Added ${created.name} (${created.role.replace('_', ' ')}) to ${req.auth.tenant.name}.`,
      req,
    });

    return res.status(201).json({
      success: true,
      message: 'Team member added successfully.',
      data: { user: sanitizeUser(created) },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateCompanyUser(req, res, next) {
  try {
    if (req.body?.role === 'super_admin') {
      return next(new AppError('Cannot assign Super Admin role inside a tenant.', 403));
    }

    // Tenant-isolated lookup: prevents cross-tenant modification
    const user = await User.findOne({
      _id: req.params.id,
      tenantId: req.auth.tenantId,
    });

    if (!user) {
      return next(new AppError('Team member not found in your organization.', 404));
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

    if (req.body?.role !== undefined) {
      if (!COMPANY_ROLES.includes(req.body.role)) {
        return next(new AppError('Role must be company_admin or employee.', 400));
      }
      if (isSelf && req.body.role !== 'company_admin') {
        return next(new AppError('You cannot demote your own Company Admin role.', 400));
      }
      user.role = req.body.role;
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

    if (typeof req.body?.password === 'string' && req.body.password.length > 0) {
      const passwordErr = validatePasswordStrength(req.body.password);
      if (passwordErr) {
        return next(new AppError(passwordErr, 400));
      }
      user.passwordHash = await User.hashPassword(req.body.password);
    }

    await user.save();

    await recordActivity({
      tenantId: req.auth.tenantId,
      actor: req.auth.user,
      action: 'COMPANY_USER_UPDATED',
      targetType: 'user',
      targetId: user._id,
      summary: `Updated team member ${user.name}.`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Team member updated successfully.',
      data: { user: sanitizeUser(user) },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteCompanyUser(req, res, next) {
  try {
    if (req.params.id === req.auth.userId) {
      return next(new AppError('You cannot delete your own account.', 400));
    }

    const user = await User.findOne({
      _id: req.params.id,
      tenantId: req.auth.tenantId,
    });

    if (!user) {
      return next(new AppError('Team member not found in your organization.', 404));
    }

    const deletedName = user.name;
    await User.deleteOne({ _id: user._id, tenantId: req.auth.tenantId });

    await recordActivity({
      tenantId: req.auth.tenantId,
      actor: req.auth.user,
      action: 'COMPANY_USER_DELETED',
      targetType: 'user',
      targetId: user._id,
      summary: `Removed ${deletedName} from ${req.auth.tenant.name}.`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Team member "${deletedName}" removed successfully.`,
    });
  } catch (err) {
    return next(err);
  }
}
