import { Router } from 'express';
import { reportsController } from './reports.controller';
import { authenticateJWT } from '../../middlewares/auth.middleware';

const router = Router();

router.get('/', authenticateJWT, (req, res, next) =>
  reportsController.exportProducts(req, res, next)
);

export const reportsRoutes = router;
