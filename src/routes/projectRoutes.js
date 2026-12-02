import { Router } from 'express';
import {
  createProject,
  deleteProject,
  listProjects,
  updateProject,
} from '../controllers/projectController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireRole, requireTenantScope } from '../middleware/rbac.js';
import { validateObjectIdParam } from '../middleware/validate.js';

const router = Router();

router.use(requireAuth, requireTenantScope);

router.get('/', listProjects);
router.post('/', createProject);
router.patch('/:id', validateObjectIdParam('id'), updateProject);
router.delete('/:id', requireRole('company_admin'), validateObjectIdParam('id'), deleteProject);

export default router;
