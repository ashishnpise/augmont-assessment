import { Router } from 'express';
import { categoriesController } from './categories.controller';
import { authenticateJWT, optionalAuth } from '../../middlewares/auth.middleware';
import { authorizePermission } from '../../middlewares/rbac.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import {
  queryCategoriesSchema,
  createCategorySchema,
  updateCategorySchema,
  categoryParamSchema,
} from './categories.dto';

const router = Router();

router.get(
  '/',
  optionalAuth,
  validateRequest({ query: queryCategoriesSchema }),
  (req, res, next) => categoriesController.listAll(req, res, next)
);

router.get(
  '/:id',
  optionalAuth,
  validateRequest({ params: categoryParamSchema }),
  (req, res, next) => categoriesController.findById(req, res, next)
);

router.post(
  '/',
  authenticateJWT,
  authorizePermission('CREATE', 'CATEGORY'),
  validateRequest({ body: createCategorySchema }),
  (req, res, next) => categoriesController.create(req, res, next)
);

router.put(
  '/:id',
  authenticateJWT,
  authorizePermission('UPDATE', 'CATEGORY'),
  validateRequest({ params: categoryParamSchema, body: updateCategorySchema }),
  (req, res, next) => categoriesController.update(req, res, next)
);

router.delete(
  '/:id',
  authenticateJWT,
  authorizePermission('DELETE', 'CATEGORY'),
  validateRequest({ params: categoryParamSchema }),
  (req, res, next) => categoriesController.delete(req, res, next)
);

export const categoriesRoutes = router;
