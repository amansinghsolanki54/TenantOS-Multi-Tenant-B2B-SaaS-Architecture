/**
 * Single source of truth for TenantOS subscription plans (demo billing & seat limits).
 */
export const PLAN_CATALOG = Object.freeze({
  starter: {
    id: 'starter',
    name: 'Starter',
    monthlyPrice: 29,
    maxUsers: 10,
    maxProjects: 25,
    description: 'Essential workspace isolation and RBAC for early-stage teams.',
    features: [
      'Up to 10 team members',
      'Up to 25 active projects',
      'Role-based access control',
      '30-day activity audit trail',
    ],
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    monthlyPrice: 79,
    maxUsers: 50,
    maxProjects: 200,
    description: 'Expanded capacity, custom branding, and full operational visibility.',
    features: [
      'Up to 50 team members',
      'Up to 200 active projects',
      'Custom workspace accent branding',
      'Full activity log retention & filters',
    ],
  },
  enterprise: {
    id: 'enterprise',
    name: 'Enterprise',
    monthlyPrice: 199,
    maxUsers: 500,
    maxProjects: 5000,
    description: 'High-scale multi-tenant workspace with priority limits and governance.',
    features: [
      'Up to 500 team members',
      'Up to 5,000 active projects',
      'Advanced tenant governance controls',
      'Dedicated SLA & compliance audit export',
    ],
  },
});

export const PLAN_IDS = Object.freeze(Object.keys(PLAN_CATALOG));
export const TENANT_STATUSES = Object.freeze(['active', 'trial', 'suspended']);
export const USER_ROLES = Object.freeze(['super_admin', 'company_admin', 'employee']);
export const USER_STATUSES = Object.freeze(['active', 'invited', 'disabled']);
export const PROJECT_STATUSES = Object.freeze(['planning', 'in_progress', 'review', 'completed']);
export const PROJECT_PRIORITIES = Object.freeze(['low', 'medium', 'high', 'critical']);
