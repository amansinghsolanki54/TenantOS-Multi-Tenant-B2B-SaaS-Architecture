import { Router } from 'express';
import { listCompanyLogs } from '../controllers/logController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole, requireTenantScope } from '../middleware/rbac.js';

const router = Router();

router.use(requireAuth, requireTenantScope, requireRole('company_admin'));

router.get('/', listCompanyLogs);

export default router;
