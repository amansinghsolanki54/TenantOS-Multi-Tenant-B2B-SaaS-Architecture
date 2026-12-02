import { AppError } from '../utils/AppError.js';

/**
 * Restricts access to one or more explicit user roles.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError('Authentication required.', 401));
    }

    if (!allowedRoles.includes(req.auth.role)) {
      return next(
        new AppError('You do not have permission to perform this action.', 403)
      );
    }

    return next();
  };
}

/**
 * Restricts access strictly to Platform Super Admins (no tenant binding).
 */
export function requireSuperAdmin(req, _res, next) {
  if (!req.auth) {
    return next(new AppError('Authentication required.', 401));
  }

  if (req.auth.role !== 'super_admin' || req.auth.tenantId !== null) {
    return next(
      new AppError('Platform Super Admin privileges are required.', 403)
    );
  }

  return next();
}

/**
 * Restricts access strictly to tenant-bound roles (Company Admin or Employee).
 * Super Admins must use /api/v1/admin/* endpoints rather than tenant workspace routes.
 */
export function requireTenantScope(req, _res, next) {
  if (!req.auth) {
    return next(new AppError('Authentication required.', 401));
  }

  if (req.auth.role === 'super_admin' || !req.auth.tenantId) {
    return next(
      new AppError('This endpoint requires a company workspace context.', 403)
    );
  }

  return next();
}
