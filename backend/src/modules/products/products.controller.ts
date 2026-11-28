import fs from 'node:fs';
import { Request, Response, NextFunction } from 'express';
import { productsService } from './products.service';

export class ProductsController {
  async listProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const result = await productsService.listProducts(req.query as any, Boolean(req.user));
      res.status(200).json({
        success: true,
        data: result.products,
        pagination: result.pagination,
      });
    } catch (error) {
      next(error);
    }
  }

  async getProducts(req: Request, res: Response, next: NextFunction): Promise<void> {
    return this.listProducts(req, res, next);
  }

  async findById(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params.id as string;
      const product = await productsService.findById(id, Boolean(req.user));
      res.status(200).json({
        success: true,
        data: { product },
      });
    } catch (error) {
      next(error);
    }
  }

  async create(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let imageUrl = req.body.imageUrl;
      if (req.file) {
        imageUrl = `/uploads/products/${req.file.filename}`;
      }

      const payload = {
        ...req.body,
        imageUrl,
      };

      const product = await productsService.create(payload, req.user!.id);
      res.status(201).json({
        success: true,
        message: 'Product created successfully',
        data: { product },
      });
    } catch (error) {
      if (req.file?.path) {
        fs.promises.unlink(req.file.path).catch(() => {});
      }
      next(error);
    }
  }

  async update(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      let imageUrl = req.body.imageUrl;
      if (req.file) {
        imageUrl = `/uploads/products/${req.file.filename}`;
      } else if (req.body.removeImage === true) {
        imageUrl = null;
      }

      const payload = {
        ...req.body,
        ...(imageUrl !== undefined ? { imageUrl } : {}),
      };

      const id = req.params.id as string;
      const product = await productsService.update(id, payload, req.user!.id);
      res.status(200).json({
        success: true,
        message: 'Product updated successfully',
        data: { product },
      });
    } catch (error) {
      if (req.file?.path) {
        fs.promises.unlink(req.file.path).catch(() => {});
      }
      next(error);
    }
  }

  async delete(req: Request, res: Response, next: NextFunction): Promise<void> {
    try {
      const id = req.params.id as string;
      const result = await productsService.delete(id, req.user!.id);
      res.status(200).json({
        success: true,
        message: result.message,
      });
    } catch (error) {
      next(error);
    }
  }
}

export const productsController = new ProductsController();
