import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { PLAN_CATALOG } from '../config/plans.js';
import { User } from '../models/User.js';
import { Tenant } from '../models/Tenant.js';
import { AppError } from '../utils/AppError.js';
import { recordActivity } from '../utils/auditLogger.js';
import {
  AUTH_COOKIE_NAME,
  extractToken,
  getAuthCookieOptions,
  signAuthToken,
} from '../middleware/auth.js';
import {
  isValidEmail,
  sanitizeTenant,
  sanitizeUser,
  validatePasswordStrength,
} from '../middleware/validate.js';

export async function login(req, res, next) {
  try {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!isValidEmail(email) || !password) {
      return next(new AppError('Please provide a valid email address and password.', 400));
    }

    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user) {
      return next(new AppError('Invalid email or password.', 401));
    }

    const isPasswordMatch = await user.comparePassword(password);
    if (!isPasswordMatch) {
      return next(new AppError('Invalid email or password.', 401));
    }

    if (user.status !== 'active') {
      return next(
        new AppError('Your account is currently disabled or pending activation.', 403)
      );
    }

    let tenant = null;
    if (user.role !== 'super_admin') {
      tenant = await Tenant.findById(user.tenantId).lean();
      if (!tenant) {
        return next(new AppError('Assigned organization workspace was not found.', 403));
      }
      if (tenant.status === 'suspended') {
        return next(
          new AppError(
            'Your organization workspace is currently suspended. Contact your administrator.',
            403
          )
        );
      }
    }

    user.lastLoginAt = new Date();
    await user.save({ validateBeforeSave: false });

    const token = signAuthToken(user._id);
    res.cookie(AUTH_COOKIE_NAME, token, getAuthCookieOptions());

    await recordActivity({
      tenantId: tenant ? tenant._id : null,
      actor: user,
      action: 'USER_LOGIN',
      targetType: 'session',
      targetId: user._id,
      summary: `${user.name} signed in.`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Signed in successfully.',
      data: {
        user: sanitizeUser(user),
        tenant: sanitizeTenant(tenant),
        planDetails: tenant ? PLAN_CATALOG[tenant.plan] || null : null,
      },
    });
  } catch (err) {
    return next(err);
  }
}

export async function logout(req, res, next) {
  try {
    const token = extractToken(req);
    if (token) {
      try {
        const decoded = jwt.verify(token, env.jwtSecret);
        const user = await User.findById(decoded.sub).lean();
        if (user) {
          await recordActivity({
            tenantId: user.tenantId || null,
            actor: user,
            action: 'USER_LOGOUT',
            targetType: 'session',
            targetId: user._id,
            summary: `${user.name} signed out.`,
            req,
          });
        }
      } catch {
        // Ignore expired/invalid tokens on logout
      }
    }

    res.clearCookie(AUTH_COOKIE_NAME, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.isProduction,
      path: '/',
    });

    return res.status(200).json({
      success: true,
      message: 'Signed out successfully.',
    });
  } catch (err) {
    return next(err);
  }
}

export async function getCurrentSession(req, res) {
  const { user, tenant } = req.auth;
  return res.status(200).json({
    success: true,
    data: {
      user: sanitizeUser(user),
      tenant: sanitizeTenant(tenant),
      planDetails: tenant ? PLAN_CATALOG[tenant.plan] || null : null,
    },
  });
}

export async function changeOwnPassword(req, res, next) {
  try {
    const currentPassword =
      typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword =
      typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';

    if (!currentPassword || !newPassword) {
      return next(new AppError('Current password and new password are required.', 400));
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      return next(new AppError(strengthError, 400));
    }

    const user = await User.findById(req.auth.userId).select('+passwordHash');
    if (!user) {
      return next(new AppError('User account not found.', 404));
    }

    const isMatch = await user.comparePassword(currentPassword);
    if (!isMatch) {
      return next(new AppError('Current password is incorrect.', 400));
    }

    user.passwordHash = await User.hashPassword(newPassword);
    await user.save();

    await recordActivity({
      tenantId: req.auth.tenantId,
      actor: req.auth.user,
      action: 'PASSWORD_CHANGED',
      targetType: 'user',
      targetId: user._id,
      summary: `${user.name} updated their account password.`,
      req,
    });

    return res.status(200).json({
      success: true,
      message: 'Password updated successfully.',
    });
  } catch (err) {
    return next(err);
  }
}
