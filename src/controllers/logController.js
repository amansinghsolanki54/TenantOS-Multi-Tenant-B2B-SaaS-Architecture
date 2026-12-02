import { USER_ROLES } from '../config/plans.js';
import { ActivityLog } from '../models/ActivityLog.js';
import {
  buildPaginationMeta,
  escapeRegex,
  parsePagination,
} from '../utils/pagination.js';

export async function listCompanyLogs(req, res, next) {
  try {
    const { page, limit, skip, search } = parsePagination(req.query, { defaultLimit: 12 });
    const filter = { tenantId: req.auth.tenantId };

    if (search) {
      const rx = new RegExp(escapeRegex(search), 'i');
      filter.$or = [
        { summary: rx },
        { actorName: rx },
        { actorEmail: rx },
        { action: rx },
      ];
    }

    if (USER_ROLES.includes(req.query.actorRole) && req.query.actorRole !== 'super_admin') {
      filter.actorRole = req.query.actorRole;
    }

    if (typeof req.query.targetType === 'string' && req.query.targetType.trim()) {
      filter.targetType = req.query.targetType.trim();
    }

    const [total, logs] = await Promise.all([
      ActivityLog.countDocuments(filter),
      ActivityLog.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        items: logs.map((log) => ({
          id: String(log._id),
          action: log.action,
          targetType: log.targetType,
          summary: log.summary,
          actorName: log.actorName,
          actorEmail: log.actorEmail,
          actorRole: log.actorRole,
          createdAt: log.createdAt,
        })),
        pagination: buildPaginationMeta(total, page, limit),
      },
    });
  } catch (err) {
    return next(err);
  }
}
