import { fn, col, Op, WhereOptions } from 'sequelize';
import { sequelize } from '../../config/database';
import { Category } from '../../models/category.model';
import { User } from '../../models/user.model';
import { Product } from '../../models/product.model';
import { recordAuditLog } from '../audit-logs/audit.service';
import { QueryCategoriesDto, CreateCategoryDto, UpdateCategoryDto } from './categories.dto';

export class CategoriesService {
  async listAll(query?: Partial<QueryCategoriesDto>, includeAuditUsers = false) {
    const search = query?.search?.trim() || '';
    const sortBy = query?.sortBy || 'createdAt';
    const sortOrder = query?.sortOrder || 'DESC';
    const isPaginated = query?.page !== undefined || query?.limit !== undefined;
    const page = query?.page ?? 1;
    const limit = query?.limit ?? 10;

    const where: WhereOptions<any> = {
      deletedAt: null,
    };

    if (search) {
      where.name = { [Op.iLike]: `%${search}%` };
    }

    const { count, rows: categories } = await Category.findAndCountAll({
      where,
      ...(includeAuditUsers
        ? {
            include: [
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
            ],
          }
        : {
            attributes: { exclude: ['createdBy', 'updatedBy'] },
          }),
      order: [[sortBy, sortOrder]],
      ...(isPaginated ? { limit, offset: (page - 1) * limit } : {}),
      distinct: true,
    });

    const categoryIds = categories.map((cat) => cat.id);
    const productCounts =
      categoryIds.length > 0
        ? ((await Product.findAll({
            attributes: ['categoryId', [fn('COUNT', col('id')), 'count']],
            where: {
              deletedAt: null,
              categoryId: { [Op.in]: categoryIds },
            },
            group: ['categoryId'],
            raw: true,
          })) as unknown as Array<{ categoryId: string; count: string | number }>)
        : [];

    const countByCategoryId = new Map<string, number>();
    for (const row of productCounts) {
      countByCategoryId.set(row.categoryId, Number(row.count) || 0);
    }

    const enriched = categories.map((cat) => ({
      ...cat.get({ plain: true }),
      productCount: countByCategoryId.get(cat.id) ?? 0,
    }));

    const resolvedLimit = isPaginated ? limit : Math.max(1, count);

    return {
      categories: enriched,
      pagination: {
        total: count,
        page: isPaginated ? page : 1,
        limit: resolvedLimit,
        totalPages: Math.max(1, Math.ceil(count / resolvedLimit)),
      },
    };
  }

  async findById(id: string, includeAuditUsers = false) {
    const category = await Category.findOne({
      where: { id, deletedAt: null },
      ...(includeAuditUsers
        ? {}
        : { attributes: { exclude: ['createdBy', 'updatedBy'] } }),
      include: [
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
        {
          model: Product,
          as: 'products',
          where: { deletedAt: null },
          required: false,
          attributes: ['id', 'name', 'price', 'imageUrl'],
        },
      ],
    });

    if (!category) {
      const error: any = new Error('Category not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    const plain = category.get({ plain: true }) as any;
    return {
      ...plain,
      productCount: Array.isArray(plain.products) ? plain.products.length : 0,
    };
  }

  async create(data: CreateCategoryDto, userId: string) {
    const existing = await Category.findOne({
      where: { name: data.name, deletedAt: null },
    });

    if (existing) {
      const error: any = new Error(`Category with name "${data.name}" already exists`);
      error.statusCode = 409;
      error.isPublic = true;
      throw error;
    }

    const category = await Category.create({
      name: data.name,
      createdBy: userId,
    });

    await recordAuditLog({
      entityName: 'CATEGORY',
      entityId: category.id,
      action: 'CREATE',
      performedBy: userId,
      changesDiff: {
        name: { old: null, new: category.name },
      },
    });

    return this.findById(category.id, true);
  }

  async update(id: string, data: UpdateCategoryDto, userId: string) {
    const category = await Category.findOne({
      where: { id, deletedAt: null },
    });

    if (!category) {
      const error: any = new Error('Category not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    if (data.name !== category.name) {
      const duplicate = await Category.findOne({
        where: { name: data.name, deletedAt: null },
      });
      if (duplicate && duplicate.id !== id) {
        const error: any = new Error(`Category with name "${data.name}" already exists`);
        error.statusCode = 409;
        error.isPublic = true;
        throw error;
      }
    }

    const oldName = category.name;
    category.name = data.name;
    category.updatedBy = userId;
    await category.save();

    await recordAuditLog({
      entityName: 'CATEGORY',
      entityId: category.id,
      action: 'UPDATE',
      performedBy: userId,
      changesDiff: {
        name: { old: oldName, new: category.name },
      },
    });

    return this.findById(category.id, true);
  }

  async delete(id: string, userId: string) {
    const category = await Category.findOne({
      where: { id, deletedAt: null },
    });

    if (!category) {
      const error: any = new Error('Category not found');
      error.statusCode = 404;
      error.isPublic = true;
      throw error;
    }

    const transaction = await sequelize.transaction();
    try {
      // Soft delete any associated active products
      await Product.destroy({
        where: { categoryId: id },
        transaction,
      });

      // Soft delete category
      await category.destroy({ transaction });

      await transaction.commit();
    } catch (error) {
      await transaction.rollback();
      throw error;
    }

    await recordAuditLog({
      entityName: 'CATEGORY',
      entityId: id,
      action: 'DELETE',
      performedBy: userId,
      changesDiff: {
        deletedCategory: category.name,
      },
    });

    return { id, message: 'Category and associated products soft-deleted successfully' };
  }
}

export const categoriesService = new CategoriesService();
