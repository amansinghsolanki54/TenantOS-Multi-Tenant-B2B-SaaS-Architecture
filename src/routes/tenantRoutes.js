import { Router } from 'express';
import {
  getCompanyDashboard,
  getCompanySettings,
  getSubscriptionOverview,
  updateCompanySettings,
  updateSubscriptionPlan,
} from '../controllers/tenantController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole, requireTenantScope } from '../middleware/rbac.js';

const router = Router();

router.use(requireAuth, requireTenantScope);

router.get('/dashboard', getCompanyDashboard);
router.get('/settings', getCompanySettings);
router.patch('/settings', requireRole('company_admin'), updateCompanySettings);

router.get('/subscription', getSubscriptionOverview);
router.patch('/subscription', requireRole('company_admin'), updateSubscriptionPlan);

export default router;
