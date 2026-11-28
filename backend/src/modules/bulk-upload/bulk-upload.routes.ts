import { Router } from 'express';
import { z } from 'zod';
import { bulkUploadController } from './bulk-upload.controller';
import { authenticateJWT } from '../../middlewares/auth.middleware';
import { authorizePermission } from '../../middlewares/rbac.middleware';
import { uploadBulkFile } from '../../middlewares/upload.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';

const router = Router();

const jobIdParamSchema = z.object({
  jobId: z.string().uuid('Invalid bulk upload job UUID'),
});

// List bulk upload jobs with pagination
router.get('/', authenticateJWT, (req, res, next) =>
  bulkUploadController.listJobs(req, res, next)
);

// Initiate bulk upload (202 Accepted)
router.post(
  '/',
  authenticateJWT,
  authorizePermission('CREATE', 'PRODUCT'),
  uploadBulkFile.single('file'),
  (req, res, next) => bulkUploadController.upload(req, res, next)
);

// Server-Sent Events (SSE) real-time stream
router.get(
  '/:jobId/progress',
  authenticateJWT,
  validateRequest({ params: jobIdParamSchema }),
  (req, res, next) => bulkUploadController.streamJobProgress(req, res, next)
);

// Download error logs for a bulk upload job (CSV or JSON)
router.get(
  '/:jobId/errors',
  authenticateJWT,
  validateRequest({ params: jobIdParamSchema }),
  (req, res, next) => bulkUploadController.downloadErrorLogs(req, res, next)
);

// REST job status snapshot
router.get(
  '/:jobId',
  authenticateJWT,
  validateRequest({ params: jobIdParamSchema }),
  (req, res, next) => bulkUploadController.getJobStatus(req, res, next)
);

// Resume interrupted or failed job
router.post(
  '/:jobId/resume',
  authenticateJWT,
  authorizePermission('CREATE', 'PRODUCT'),
  validateRequest({ params: jobIdParamSchema }),
  (req, res, next) => bulkUploadController.resumeJob(req, res, next)
);

export const bulkUploadRoutes = router;
