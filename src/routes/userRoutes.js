import { Router } from 'express';
import {
  createCompanyUser,
  deleteCompanyUser,
  listCompanyUsers,
  updateCompanyUser,
} from '../controllers/userController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole, requireTenantScope } from '../middleware/rbac.js';
import { validateObjectIdParam } from '../middleware/validate.js';

const router = Router();

router.use(requireAuth, requireTenantScope);

router.get('/', listCompanyUsers);
router.post('/', requireRole('company_admin'), createCompanyUser);
router.patch('/:id', requireRole('company_admin'), validateObjectIdParam('id'), updateCompanyUser);
router.delete('/:id', requireRole('company_admin'), validateObjectIdParam('id'), deleteCompanyUser);

export default router;
