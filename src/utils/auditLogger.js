import { ActivityLog } from '../models/ActivityLog.js';

/**
 * Records an immutable audit event without interrupting the main request if logging fails.
 */
export async function recordActivity({
  tenantId = null,
  actor,
  action,
  targetType,
  targetId = null,
  summary,
  req = null,
}) {
  if (!actor) return;

  try {
    await ActivityLog.create({
      tenantId: tenantId ?? null,
      actorId: actor._id || actor.userId || null,
      actorName: actor.name || 'System',
      actorEmail: actor.email || 'system@tenantos.local',
      actorRole: actor.role,
      action,
      targetType,
      targetId: targetId ? String(targetId) : null,
      summary,
      ipAddress: req?.ip || null,
    });
  } catch (err) {
    console.error('[AuditLogger] Failed to record activity:', err.message);
  }
}
