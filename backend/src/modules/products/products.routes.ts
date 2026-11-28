import { Router } from 'express';
import { productsController } from './products.controller';
import { bulkUploadRoutes } from '../bulk-upload/bulk-upload.routes';
import { reportsRoutes } from '../reports/reports.routes';
import { authenticateJWT, optionalAuth } from '../../middlewares/auth.middleware';
import { authorizePermission } from '../../middlewares/rbac.middleware';
import { validateRequest } from '../../middlewares/validate.middleware';
import { uploadProductImage, verifyUploadedImageMagicBytes } from '../../middlewares/upload.middleware';
import {
  queryProductsSchema,
  createProductSchema,
  updateProductSchema,
  productParamSchema,
} from './products.dto';

const router = Router();

// Submodules mounted before :id routes
router.use('/export', reportsRoutes);
router.use('/bulk-upload', bulkUploadRoutes);

// Catalog Listing (Search & Price Sort)
router.get(
  '/',
  optionalAuth,
  validateRequest({ query: queryProductsSchema }),
  (req, res, next) => productsController.listProducts(req, res, next)
);

// Single Product Details
router.get(
  '/:id',
  optionalAuth,
  validateRequest({ params: productParamSchema }),
  (req, res, next) => productsController.findById(req, res, next)
);

// Create Product with image upload
router.post(
  '/',
  authenticateJWT,
  authorizePermission('CREATE', 'PRODUCT'),
  uploadProductImage.single('image'),
  verifyUploadedImageMagicBytes,
  validateRequest({ body: createProductSchema }),
  (req, res, next) => productsController.create(req, res, next)
);

// Update Product
router.put(
  '/:id',
  authenticateJWT,
  authorizePermission('UPDATE', 'PRODUCT'),
  uploadProductImage.single('image'),
  verifyUploadedImageMagicBytes,
  validateRequest({ params: productParamSchema, body: updateProductSchema }),
  (req, res, next) => productsController.update(req, res, next)
);

// Delete Product (Admin Only)
router.delete(
  '/:id',
  authenticateJWT,
  authorizePermission('DELETE', 'PRODUCT'),
  validateRequest({ params: productParamSchema }),
  (req, res, next) => productsController.delete(req, res, next)
);

export const productsRoutes = router;
