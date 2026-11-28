import { Router } from 'express';
import { auditLogsController } from './audit-logs.controller';
import { authenticateJWT } from '../../middlewares/auth.middleware';
import { requireAdmin } from '../../middlewares/rbac.middleware';

const router = Router();

// Admin-only audit trail exploration
router.get('/', authenticateJWT, requireAdmin, (req, res, next) =>
  auditLogsController.listLogs(req, res, next)
);

export const auditLogsRoutes = router;
