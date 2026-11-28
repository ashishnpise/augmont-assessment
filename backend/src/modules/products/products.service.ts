import fs from 'node:fs';
import path from 'node:path';
import { Op, WhereOptions } from 'sequelize';
import { env } from '../../config/env';
import { Product } from '../../models/product.model';
import { Category } from '../../models/category.model';
import { User } from '../../models/user.model';
import { recordAuditLog } from '../audit-logs/audit.service';
import { QueryProductsDto, CreateProductDto, UpdateProductDto } from './products.dto';

export class ProductsService {
  private removeLocalProductImage(imageUrl?: string | null): void {
    if (!imageUrl || !imageUrl.startsWith('/uploads/products/')) {
      return;
    }
    const productsDir = path.resolve(process.cwd(), env.UPLOAD_DIR, 'products');
    const fileName = path.basename(imageUrl);
    const targetPath = path.resolve(productsDir, fileName);
    if (targetPath.startsWith(productsDir + path.sep)) {
      fs.promises.unlink(targetPath).catch(() => {});
    }
  }
  async listProducts(query: QueryProductsDto, includeAuditUsers = false) {
    const { page, limit, search, categoryId, minPrice, maxPrice, sortBy, sortOrder } = query;
    const offset = (page - 1) * limit;

    const where: any = {
      deletedAt: null,
    };

    if (categoryId) {
      where.categoryId = categoryId;
    }

    if (minPrice !== undefined || maxPrice !== undefined) {
      const priceFilter: any = {};
      if (minPrice !== undefined) priceFilter[Op.gte] = minPrice;
      if (maxPrice !== undefined) priceFilter[Op.lte] = maxPrice;
      where.price = priceFilter;
    }

    if (search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${search}%` } },
        { '$category.name$': { [Op.iLike]: `%${search}%` } },
      ];
    }

    const orderClause: any =
      sortBy === 'category'
        ? [[{ model: Category, as: 'category' }, 'name', sortOrder]]
        : [[sortBy, sortOrder]];

    const { count, rows } = await Product.findAndCountAll({
      where,
      ...(includeAuditUsers
        ? {}
        : { attributes: { exclude: ['createdBy', 'updatedBy'] } }),
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name'],
          where: { deletedAt: null },
          required: false,
        },
        ...(includeAuditUsers
          ? [
              {
                model: User,
                as: 'creator',
                attributes: ['id', 'email', 'role'],
              },
              {
                model: User,
                as: 'updater',
                attributes: ['id', 'email', 'role'],
              },
            ]
          : []),
      ],
      order: orderClause,
      limit,
      offset,
      distinct: true,
    });

    return {
      products: rows,
      pagination: {
        total: count,
        page,
        limit,
        totalPages: Math.ceil(count / limit),
      },
    };
  }

  async findById(id: string, includeAuditUsers = false) {
    const product = await Product.findOne({
      where: { id, deletedAt: null },
      ...(includeAuditUsers
        ? {}
        : { attributes: { exclude: ['createdBy', 'updatedBy'] } }),
      include: [
        {
          model: Category,
          as: 'category',
          attributes: ['id', 'name'],
        },
        ...(includeAuditUsers
          ? [
              {
                model: User,
                as: 'creator',
                attributes: ['id', 'email', 'role'],
              },
              {
                model: User,
                as: 'updater',
                attributes: ['id', 'email', 'role'],
              },
            ]
          : []),
      ],
    });

    if (!product) {
      const error: any = new Error('Product not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    return product;
  }

  async create(data: CreateProductDto, userId: string) {
    const category = await Category.findOne({
      where: { id: data.categoryId, deletedAt: null },
    });

    if (!category) {
      const error: any = new Error('Referenced category does not exist or has been deleted');
      error.statusCode = 400;
      error.isPublic = true;
      throw error;
    }

    const existing = await Product.findOne({
      where: {
        name: data.name,
        categoryId: data.categoryId,
        deletedAt: null,
      },
    });

    if (existing) {
      const error: any = new Error(
        `Product with name "${data.name}" already exists in category "${category.name}"`
      );
      error.statusCode = 409;
      error.isPublic = true;
      throw error;
    }

    const product = await Product.create({
      name: data.name,
      price: data.price,
      categoryId: data.categoryId,
      imageUrl: data.imageUrl || null,
      createdBy: userId,
    });

    await recordAuditLog({
      entityName: 'PRODUCT',
      entityId: product.id,
      action: 'CREATE',
      performedBy: userId,
      changesDiff: {
        name: { old: null, new: product.name },
        price: { old: null, new: product.price },
        categoryId: { old: null, new: product.categoryId },
        imageUrl: { old: null, new: product.imageUrl },
      },
    });

    return this.findById(product.id, true);
  }

  async update(id: string, data: UpdateProductDto, userId: string) {
    const product = await Product.findOne({
      where: { id, deletedAt: null },
    });

    if (!product) {
      const error: any = new Error('Product not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    const targetCategoryId = data.categoryId || product.categoryId;
    const targetName = data.name || product.name;

    if (data.categoryId && data.categoryId !== product.categoryId) {
      const category = await Category.findOne({
        where: { id: data.categoryId, deletedAt: null },
      });
      if (!category) {
        const error: any = new Error('Referenced target category does not exist or has been deleted');
        error.statusCode = 400;
        error.isPublic = true;
        throw error;
      }
    }

    if (data.name || data.categoryId) {
      const duplicate = await Product.findOne({
        where: {
          name: targetName,
          categoryId: targetCategoryId,
          deletedAt: null,
        },
      });

      if (duplicate && duplicate.id !== id) {
        const error: any = new Error(
          `Another product with name "${targetName}" already exists in this category`
        );
        error.statusCode = 409;
        error.isPublic = true;
        throw error;
      }
    }

    const previousImageUrl = product.imageUrl;
    const diff: Record<string, any> = {};
    if (data.name !== undefined && data.name !== product.name) {
      diff.name = { old: product.name, new: data.name };
      product.name = data.name;
    }
    if (data.price !== undefined && data.price !== product.price) {
      diff.price = { old: product.price, new: data.price };
      product.price = data.price;
    }
    if (data.categoryId !== undefined && data.categoryId !== product.categoryId) {
      diff.categoryId = { old: product.categoryId, new: data.categoryId };
      product.categoryId = data.categoryId;
    }
    if (data.imageUrl !== undefined && data.imageUrl !== product.imageUrl) {
      diff.imageUrl = { old: product.imageUrl, new: data.imageUrl };
      product.imageUrl = data.imageUrl;
    }

    product.updatedBy = userId;
    await product.save();

    if (
      previousImageUrl &&
      data.imageUrl !== undefined &&
      data.imageUrl !== previousImageUrl
    ) {
      this.removeLocalProductImage(previousImageUrl);
    }

    if (Object.keys(diff).length > 0) {
      await recordAuditLog({
        entityName: 'PRODUCT',
        entityId: product.id,
        action: 'UPDATE',
        performedBy: userId,
        changesDiff: diff,
      });
    }

    return this.findById(product.id, true);
  }

  async delete(id: string, userId: string) {
    const product = await Product.findOne({
      where: { id, deletedAt: null },
    });

    if (!product) {
      const error: any = new Error('Product not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    await product.destroy();
    this.removeLocalProductImage(product.imageUrl);

    await recordAuditLog({
      entityName: 'PRODUCT',
      entityId: id,
      action: 'DELETE',
      performedBy: userId,
      changesDiff: {
        deletedProduct: product.name,
        price: product.price,
      },
    });

    return { id, message: 'Product soft-deleted successfully' };
  }
}

export const productsService = new ProductsService();
