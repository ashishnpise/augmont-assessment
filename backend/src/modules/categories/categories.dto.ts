import { z } from 'zod';

export const queryCategoriesSchema = z.object({
  page: z
    .string()
    .optional()
    .transform((val) => (val !== undefined && val !== '' ? Math.max(1, parseInt(val, 10) || 1) : undefined)),
  limit: z
    .string()
    .optional()
    .transform((val) =>
      val !== undefined && val !== '' ? Math.min(100, Math.max(1, parseInt(val, 10) || 10)) : undefined
    ),
  search: z
    .string()
    .optional()
    .default('')
    .transform((val) => val.trim()),
  sortBy: z.enum(['name', 'createdAt', 'updatedAt']).optional().default('createdAt'),
  sortOrder: z
    .enum(['ASC', 'DESC', 'asc', 'desc'])
    .optional()
    .default('DESC')
    .transform((val) => val.toUpperCase() as 'ASC' | 'DESC'),
});

export const createCategorySchema = z.object({
  name: z
    .string()
    .min(2, 'Category name must be at least 2 characters')
    .max(255, 'Category name cannot exceed 255 characters')
    .trim(),
});

export const updateCategorySchema = z.object({
  name: z
    .string()
    .min(2, 'Category name must be at least 2 characters')
    .max(255, 'Category name cannot exceed 255 characters')
    .trim(),
});

export const categoryParamSchema = z.object({
  id: z.string().uuid('Invalid category UUID'),
});

export type QueryCategoriesDto = z.infer<typeof queryCategoriesSchema>;
export type CreateCategoryDto = z.infer<typeof createCategorySchema>;
export type UpdateCategoryDto = z.infer<typeof updateCategorySchema>;
