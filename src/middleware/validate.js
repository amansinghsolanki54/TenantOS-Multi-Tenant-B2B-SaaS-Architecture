import mongoose from 'mongoose';
import { AppError } from '../utils/AppError.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidObjectId(id) {
  return typeof id === 'string' && mongoose.Types.ObjectId.isValid(id);
}

/**
 * Middleware that validates `:id` (or custom param) as a Mongo ObjectId.
 */
export function validateObjectIdParam(paramName = 'id') {
  return (req, _res, next) => {
    const value = req.params?.[paramName];
    if (!isValidObjectId(value)) {
      return next(new AppError(`Invalid ${paramName} identifier.`, 400));
    }
    return next();
  };
}

export function isValidEmail(email) {
  return typeof email === 'string' && EMAIL_RE.test(email.trim());
}

export function isValidHexColor(color) {
  return typeof color === 'string' && HEX_COLOR_RE.test(color.trim());
}

export function isValidSlug(slug) {
  return typeof slug === 'string' && SLUG_RE.test(slug.trim());
}

export function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters.';
  }
  if (!/[A-Za-z]/.test(password) || !/\d/.test(password)) {
    return 'Password must include at least one letter and one number.';
  }
  return null;
}

export function sanitizeUser(user) {
  if (!user) return null;
  return {
    id: String(user._id),
    name: user.name,
    email: user.email,
    role: user.role,
    tenantId: user.tenantId ? String(user.tenantId) : null,
    jobTitle: user.jobTitle || 'Team Member',
    status: user.status,
    lastLoginAt: user.lastLoginAt || null,
    createdAt: user.createdAt,
  };
}

export function sanitizeTenant(tenant) {
  if (!tenant) return null;
  return {
    id: String(tenant._id),
    name: tenant.name,
    slug: tenant.slug,
    industry: tenant.industry || 'Technology',
    plan: tenant.plan,
    status: tenant.status,
    maxUsers: tenant.maxUsers,
    settings: tenant.settings || {},
    createdAt: tenant.createdAt,
    updatedAt: tenant.updatedAt,
  };
}
