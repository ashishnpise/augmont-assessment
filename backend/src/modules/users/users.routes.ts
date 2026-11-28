import { Router } from 'express';
import { usersController } from './users.controller';
import { authenticateJWT } from '../../middlewares/auth.middleware';
import { requireAdmin } from '../../middlewares/rbac.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import {
  queryUsersSchema,
  createUserSchema,
  updateUserSchema,
  userParamSchema,
} from './users.dto';

const router = Router();

// All user management endpoints require Admin privileges
router.use(authenticateJWT, requireAdmin);

router.get(
  '/',
  validateRequest({ query: queryUsersSchema }),
  (req, res, next) => usersController.listUsers(req, res, next)
);

router.get(
  '/:id',
  validateRequest({ params: userParamSchema }),
  (req, res, next) => usersController.findById(req, res, next)
);

router.post(
  '/',
  validateRequest({ body: createUserSchema }),
  (req, res, next) => usersController.create(req, res, next)
);

router.put(
  '/:id',
  validateRequest({ params: userParamSchema, body: updateUserSchema }),
  (req, res, next) => usersController.update(req, res, next)
);

router.delete(
  '/:id',
  validateRequest({ params: userParamSchema }),
  (req, res, next) => usersController.delete(req, res, next)
);

export const usersRoutes = router;

