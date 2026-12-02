import {
  PLAN_CATALOG,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
} from '../config/plans.js';
import { Project } from '../models/Project.js';
import { User } from '../models/User.js';
import { AppError } from '../utils/AppError.js';
import { recordActivity } from '../utils/auditLogger.js';
import {
  buildPaginationMeta,
  escapeRegex,
  parsePagination,
} from '../utils/pagination.js';
import { isValidObjectId } from '../middleware/validate.js';

function formatProject(project) {
  return {
    id: String(project._id),
    tenantId: String(project.tenantId),
    title: project.title,
    description: project.description || '',
    status: project.status,
    priority: project.priority,
    ownerId: project.ownerId?._id ? String(project.ownerId._id) : String(project.ownerId),
    ownerName: project.ownerId?.name || 'Team Member',
    ownerEmail: project.ownerId?.email || null,
    dueDate: project.dueDate || null,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

export async function listProjects(req, res, next) {
  try {
    const { page, limit, skip, search } = parsePagination(req.query, { defaultLimit: 8 });
    const filter = { tenantId: req.auth.tenantId };

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ title: rx }, { description: rx }];
    }

    if (PROJECT_STATUSES.includes(req.query.status)) {
      filter.status = req.query.status;
    }

    if (PROJECT_PRIORITIES.includes(req.query.priority)) {
      filter.priority = req.query.priority;
    }

    const [total, projects] = await Promise.all([
      Project.countDocuments(filter),
      Project.find(filter)
        .populate('ownerId', 'name email role')
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        items: projects.map(formatProject),
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function createProject(req, res, next) {
  try {
    if (
      req.auth.role === 'employee' &&
      req.auth.tenant.settings?.allowEmployeeProjectCreate === false
    ) {
      return next(
        new AppError(
          'Your company settings restrict project creation to Company Admins.',
          403
        )
      );
    }

    const title = typeof req.body?.title === 'string' ? req.body.title.trim() : '';
    const description =
      typeof req.body?.description === 'string' ? req.body.description.trim().slice(0, 600) : '';
    const status = PROJECT_STATUSES.includes(req.body?.status) ? req.body.status : 'planning';
    const priority = PROJECT_PRIORITIES.includes(req.body?.priority)
      ? req.body.priority
      : 'medium';

    if (title.length < 2 || title.length > 100) {
      return next(new AppError('Project title must be between 2 and 100 characters.', 400));
    }

    const maxProjects = PLAN_CATALOG[req.auth.tenant.plan]?.maxProjects ?? 25;
    const currentProjects = await Project.countDocuments({ tenantId: req.auth.tenantId });
    if (currentProjects >= maxProjects) {
      return next(
        new AppError(
          `Project limit reached (${currentProjects}/${maxProjects}) for your current plan.`,
          400
        )
      );
    }

    let ownerId = req.auth.userId;
    if (req.auth.role === 'company_admin' && req.body?.ownerId) {
      if (!isValidObjectId(req.body.ownerId)) {
        return next(new AppError('Invalid project owner ID.', 400));
      }
      // Verify owner belongs to the SAME tenant!
      const owner = await User.findOne({
        _id: req.body.ownerId,
        tenantId: req.auth.tenantId,
      }).lean();
      if (!owner) {
        return next(new AppError('Selected owner does not belong to your organization.', 400));
      }
      ownerId = String(owner._id);
    }

    let dueDate = null;
    if (req.body?.dueDate) {
      const parsed = new Date(req.body.dueDate);
      if (Number.isNaN(parsed.getTime())) {
        return next(new AppError('Invalid due date provided.', 400));
      }
      dueDate = parsed;
    }

    const created = await Project.create({
      tenantId: req.auth.tenantId,
      title,
      description,
      status,
      priority,
      ownerId,
      dueDate,
    });

    await created.populate('ownerId', 'name email role');

    await recordActivity({
      tenantId: req.auth.tenantId,
      actor: req.auth.user,
      action: 'PROJECT_CREATED',
      targetType: 'project',
      targetId: created._id,
      summary: `Created project "${created.title}".`,
      req,
    });

    return res.status(201).json({
      success: true,
      message: 'Project created successfully.',
      data: { project: formatProject(created) },
    });
  } catch (err) {
    return next(err);
  }
}

export async function updateProject(req, res, next) {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      tenantId: req.auth.tenantId,
    });

    if (!project) {
      return next(new AppError('Project not found in your organization.', 404));
    }

    if (typeof req.body?.title === 'string') {
      const title = req.body.title.trim();
      if (title.length < 2 || title.length > 100) {
        return next(new AppError('Project title must be between 2 and 100 characters.', 400));
      }
      project.title = title;
    }

    if (typeof req.body?.description === 'string') {
      project.description = req.body.description.trim().slice(0, 600);
    }

    if (req.body?.status !== undefined) {
      if (!PROJECT_STATUSES.includes(req.body.status)) {
        return next(new AppError('Invalid project status.', 400));
      }
      project.status = req.body.status;
    }

    if (req.body?.priority !== undefined) {
      if (!PROJECT_PRIORITIES.includes(req.body.priority)) {
        return next(new AppError('Invalid project priority.', 400));
      }
      project.priority = req.body.priority;
    }

    if (req.body?.dueDate !== undefined) {
      if (!req.body.dueDate) {
        project.dueDate = null;
      } else {
        const parsed = new Date(req.body.dueDate);
        if (Number.isNaN(parsed.getTime())) {
          return next(new AppError('Invalid due date.', 400));
        }
        project.dueDate = parsed;
      }
    }

    if (req.body?.ownerId !== undefined && req.auth.role === 'company_admin') {
      if (!isValidObjectId(req.body.ownerId)) {
        return next(new AppError('Invalid project owner ID.', 400));
      }
      const owner = await User.findOne({
        _id: req.body.ownerId,
        tenantId: req.auth.tenantId,
      }).lean();
      if (!owner) {
        return next(new AppError('Selected owner does not belong to your organization.', 400));
      }
      project.ownerId = owner._id;
    }

    await project.save();
    await project.populate('ownerId', 'name email role');

    await recordActivity({
      tenantId: req.auth.tenantId,
      actor: req.auth.user,
      action: 'PROJECT_UPDATED',
      targetType: 'project',
      targetId: project._id,
      summary: `Updated project "${project.title}" (${project.status}).`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Project updated successfully.',
      data: { project: formatProject(project) },
    });
  } catch (err) {
    return next(err);
  }
}

export async function deleteProject(req, res, next) {
  try {
    const project = await Project.findOne({
      _id: req.params.id,
      tenantId: req.auth.tenantId,
    });

    if (!project) {
      return next(new AppError('Project not found in your organization.', 404));
    }

    const title = project.title;
    await Project.deleteOne({ _id: project._id, tenantId: req.auth.tenantId });

    await recordActivity({
      tenantId: req.auth.tenantId,
      actor: req.auth.user,
      action: 'PROJECT_DELETED',
      targetType: 'project',
      targetId: project._id,
      summary: `Deleted project "${title}".`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: `Project "${title}" deleted successfully.`,
    });
  } catch (err) {
    return next(err);
  }
}
