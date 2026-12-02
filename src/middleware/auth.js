import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Tenant } from '../models/Tenant.js';
import { AppError } from '../utils/AppError.js';

export const AUTH_COOKIE_NAME = 'tenantos_token';

/**
 * Extracts JWT from HttpOnly cookie or Authorization Bearer header.
 */
export function extractToken(req) {
  const cookieToken = req.cookies?.[AUTH_COOKIE_NAME];
  if (cookieToken && typeof cookieToken === 'string') {
    return cookieToken;
  }

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }

  return null;
}

/**
 * Issues a signed JWT containing only the user's subject ID.
 * Role and tenantId are always resolved fresh from the database on each request.
 */
export function signAuthToken(userId) {
  return jwt.sign({ sub: String(userId) }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
  });
}

export function getAuthCookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.isProduction,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000,
  };
}

/**
 * Middleware: verifies JWT and loads authoritative user + tenant state from DB.
 * Never trusts role or tenantId sent by the client.
 */
export async function requireAuth(req, _res, next) {
  try {
    const token = extractToken(req);
    if (!token) {
      return next(new AppError('Authentication required. Please log in.', 401));
    }

    let decoded;
    try {
      decoded = jwt.verify(token, env.jwtSecret);
    } catch {
      return next(new AppError('Session expired or invalid. Please log in again.', 401));
    }

    const user = await User.findById(decoded.sub).lean();
    if (!user) {
      return next(new AppError('Account no longer exists.', 401));
    }

    if (user.status !== 'active') {
      return next(
        new AppError('Your account is currently disabled or pending activation.', 403)
      );
    }

    let tenant = null;
    if (user.role === 'super_admin') {
      if (user.tenantId !== null && user.tenantId !== undefined) {
        return next(new AppError('Invalid Super Admin tenant binding.', 403));
      }
    } else {
      if (!user.tenantId) {
        return next(new AppError('User is not assigned to a company workspace.', 403));
      }

      tenant = await Tenant.findById(user.tenantId).lean();
      if (!tenant) {
        return next(new AppError('Assigned organization no longer exists.', 403));
      }

      if (tenant.status === 'suspended') {
        return next(
          new AppError(
            'This organization workspace has been suspended. Contact platform support.',
            403
          )
        );
      }
    }

    req.auth = {
      userId: String(user._id),
      role: user.role,
      tenantId: tenant ? String(tenant._id) : null,
      user,
      tenant,
    };

    return next();
  } catch (err) {
    return next(err);
  }
}
