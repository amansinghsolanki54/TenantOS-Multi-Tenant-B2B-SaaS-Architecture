import { Router } from 'express';
import {
  createPlatformUser,
  createTenant,
  deletePlatformUser,
  deleteTenant,
  getPlatformOverview,
  listAllUsers,
  listPlatformLogs,
  listTenants,
  updatePlatformUser,
  updateTenant,
} from '../controllers/adminController.js';
import { requireAuth } from '../middleware/auth.js';
import { requireSuperAdmin } from '../middleware/rbac.js';
import { validateObjectIdParam } from '../middleware/validate.js';

const router = Router();

// Strictly enforce Platform Super Admin scope on every /admin route
router.use(requireAuth, requireSuperAdmin);

router.get('/overview', getPlatformOverview);

router.get('/tenants', listTenants);
router.post('/tenants', createTenant);
router.patch('/tenants/:id', validateObjectIdParam('id'), updateTenant);
router.delete('/tenants/:id', validateObjectIdParam('id'), deleteTenant);

router.get('/users', listAllUsers);
router.post('/users', createPlatformUser);
router.patch('/users/:id', validateObjectIdParam('id'), updatePlatformUser);
router.delete('/users/:id', validateObjectIdParam('id'), deletePlatformUser);

router.get('/logs', listPlatformLogs);

export default router;
