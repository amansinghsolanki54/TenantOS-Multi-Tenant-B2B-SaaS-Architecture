import mongoose from 'mongoose';
import { PLAN_CATALOG, PLAN_IDS } from '../config/plans.js';
import { Tenant } from '../models/Tenant.js';
import { User } from '../models/User.js';
import { Project } from '../models/Project.js';
import { ActivityLog } from '../models/ActivityLog.js';
import { AppError } from '../utils/AppError.js';
import { recordActivity } from '../utils/auditLogger.js';
import {
  isValidEmail,
  isValidHexColor,
  sanitizeTenant,
} from '../middleware/validate.js';

export async function getCompanyDashboard(req, res, next) {
  try {
    const tenantObjectId = new mongoose.Types.ObjectId(req.auth.tenantId);

    const [
      totalUsers,
      activeUsers,
      totalProjects,
      projectsByStatusRaw,
      projectsByPriorityRaw,
      recentProjects,
      recentLogs,
    ] = await Promise.all([
      User.countDocuments({ tenantId: tenantObjectId }),
      User.countDocuments({ tenantId: tenantObjectId, status: 'active' }),
      Project.countDocuments({ tenantId: tenantObjectId }),
      Project.aggregate([
        { $match: { tenantId: tenantObjectId } },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Project.aggregate([
        { $match: { tenantId: tenantObjectId } },
        { $group: { _id: '$priority', count: { $sum: 1 } } },
      ]),
      Project.find({ tenantId: tenantObjectId })
        .populate('ownerId', 'name email')
        .sort({ updatedAt: -1 })
        .limit(5)
        .lean(),
      ActivityLog.find({ tenantId: tenantObjectId })
        .sort({ createdAt: -1 })
        .limit(6)
        .lean(),
    ]);

    const statusCounts = { planning: 0, in_progress: 0, review: 0, completed: 0 };
    for (const row of projectsByStatusRaw) {
      if (row._id in statusCounts) statusCounts[row._id] = row.count;
    }

    const priorityCounts = { low: 0, medium: 0, high: 0, critical: 0 };
    for (const row of projectsByPriorityRaw) {
      if (row._id in priorityCounts) priorityCounts[row._id] = row.count;
    }

    const tenant = req.auth.tenant;

    return res.status(200).json({
      success: true,
      data: {
        tenant: sanitizeTenant(tenant),
        planDetails: PLAN_CATALOG[tenant.plan] || null,
        metrics: {
          totalUsers,
          activeUsers,
          maxUsers: tenant.maxUsers,
          seatUtilizationPct: Math.min(
            100,
            Math.round((totalUsers / Math.max(1, tenant.maxUsers)) * 100)
          ),
          totalProjects,
          completedProjects: statusCounts.completed,
          activeProjects: statusCounts.in_progress + statusCounts.review,
        },
        projectsByStatus: statusCounts,
        projectsByPriority: priorityCounts,
        recentProjects: recentProjects.map((p) => ({
          id: String(p._id),
          title: p.title,
          status: p.status,
          priority: p.priority,
          dueDate: p.dueDate,
          ownerName: p.ownerId?.name || 'Unassigned',
          updatedAt: p.updatedAt,
        })),
        recentActivity: recentLogs.map((log) => ({
          id: String(log._id),
          action: log.action,
          summary: log.summary,
          actorName: log.actorName,
          actorRole: log.actorRole,
          createdAt: log.createdAt,
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCompanySettings(req, res) {
  return res.status(200).json({
    success: true,
    data: {
      tenant: sanitizeTenant(req.auth.tenant),
    },
  });
}

export async function updateCompanySettings(req, res, next) {
  try {
    const tenant = await Tenant.findById(req.auth.tenantId);
    if (!tenant) {
      return next(new AppError('Organization not found.', 404));
    }

    if (typeof req.body?.name === 'string') {
      const name = req.body.name.trim();
      if (name.length < 2 || name.length > 80) {
        return next(new AppError('Company name must be between 2 and 80 characters.', 400));
      }
      tenant.name = name;
    }

    if (typeof req.body?.industry === 'string' && req.body.industry.trim()) {
      tenant.industry = req.body.industry.trim().slice(0, 60);
    }

    const incomingSettings = req.body?.settings;
    if (incomingSettings && typeof incomingSettings === 'object') {
      if (typeof incomingSettings.timezone === 'string' && incomingSettings.timezone.trim()) {
        tenant.settings.timezone = incomingSettings.timezone.trim().slice(0, 60);
      }
      if (typeof incomingSettings.supportEmail === 'string') {
        if (!isValidEmail(incomingSettings.supportEmail)) {
          return next(new AppError('Please provide a valid support email address.', 400));
        }
        tenant.settings.supportEmail = incomingSettings.supportEmail.trim().toLowerCase();
      }
      if (typeof incomingSettings.brandColor === 'string') {
        if (!isValidHexColor(incomingSettings.brandColor)) {
          return next(new AppError('Brand color must be a 6-digit hex code (e.g. #4f46e5).', 400));
        }
        tenant.settings.brandColor = incomingSettings.brandColor.trim();
      }
      if (typeof incomingSettings.allowEmployeeProjectCreate === 'boolean') {
        tenant.settings.allowEmployeeProjectCreate = incomingSettings.allowEmployeeProjectCreate;
      }
    }

    await tenant.save();

    await recordActivity({
      tenantId: tenant._id,
      actor: req.auth.user,
      action: 'SETTINGS_UPDATED',
      targetType: 'tenant',
      targetId: tenant._id,
      summary: `${req.auth.user.name} updated company workspace settings.`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Company settings saved.',
      data: {
        tenant: sanitizeTenant(tenant),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function getSubscriptionOverview(req, res, next) {
  try {
    const [userCount, projectCount] = await Promise.all([
      User.countDocuments({ tenantId: req.auth.tenantId }),
      Project.countDocuments({ tenantId: req.auth.tenantId }),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        currentPlan: req.auth.tenant.plan,
        tenantStatus: req.auth.tenant.status,
        maxUsers: req.auth.tenant.maxUsers,
        usage: {
          users: userCount,
          projects: projectCount,
        },
        plans: Object.values(PLAN_CATALOG),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateSubscriptionPlan(req, res, next) {
  try {
    const targetPlan = req.body?.plan;
    if (!PLAN_IDS.includes(targetPlan)) {
      return next(new AppError('Invalid subscription plan selected.', 400));
    }

    const tenant = await Tenant.findById(req.auth.tenantId);
    if (!tenant) {
      return next(new AppError('Organization not found.', 404));
    }

    if (tenant.plan === targetPlan) {
      return res.status(200).json({
        success: true,
        message: `Your workspace is already on the ${PLAN_CATALOG[targetPlan].name} plan.`,
        data: { tenant: sanitizeTenant(tenant) },
      });
    }

    const planConfig = PLAN_CATALOG[targetPlan];
    const [userCount, projectCount] = await Promise.all([
      User.countDocuments({ tenantId: tenant._id }),
      Project.countDocuments({ tenantId: tenant._id }),
    ]);

    if (userCount > planConfig.maxUsers) {
      return next(
        new AppError(
          `Cannot switch to ${planConfig.name} (${planConfig.maxUsers} seats) because your workspace has ${userCount} team members.`,
          400
        )
      );
    }

    if (projectCount > planConfig.maxProjects) {
      return next(
        new AppError(
          `Cannot switch to ${planConfig.name} (${planConfig.maxProjects} projects) because your workspace has ${projectCount} projects.`,
          400
        )
      );
    }

    const previousPlan = tenant.plan;
    tenant.plan = targetPlan;
    tenant.maxUsers = planConfig.maxUsers;
    if (tenant.status === 'trial') {
      tenant.status = 'active';
    }

    await tenant.save();

    await recordActivity({
      tenantId: tenant._id,
      actor: req.auth.user,
      action: 'SUBSCRIPTION_CHANGED',
      targetType: 'subscription',
      targetId: tenant._id,
      summary: `Switched demo subscription plan from ${previousPlan} to ${targetPlan}.`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Subscription updated to ${planConfig.name} plan (demo).`,
      data: {
        tenant: sanitizeTenant(tenant),
        planDetails: planConfig,
      },
    });
  } catch (err) {
    return next(err);
  }
}
