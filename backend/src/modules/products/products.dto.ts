import { z } from 'zod';

export const queryProductsSchema = z.object({
  page: z.string().optional().default('1').transform((val) => Math.max(1, parseInt(val, 10) || 1)),
  limit: z.string().optional().default('20').transform((val) => Math.min(100, Math.max(1, parseInt(val, 10) || 20))),
  search: z.string().optional().default('').transform((val) => val.trim()),
  categoryId: z.string().uuid('Invalid category ID format').optional(),
  minPrice: z.string().optional().transform((val) => (val !== undefined && val !== '' ? parseFloat(val) : undefined)),
  maxPrice: z.string().optional().transform((val) => (val !== undefined && val !== '' ? parseFloat(val) : undefined)),
  sortBy: z.enum(['price', 'name', 'createdAt', 'updatedAt', 'category']).optional().default('createdAt'),
  sortOrder: z.enum(['ASC', 'DESC', 'asc', 'desc']).optional().default('DESC').transform((val) => val.toUpperCase() as 'ASC' | 'DESC'),
});

export const createProductSchema = z.object({
  name: z.string().min(1, 'Product name is required').max(255, 'Product name cannot exceed 255 characters').trim(),
  price: z.union([z.string(), z.number()]).transform((val) => {
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (isNaN(num) || num < 0) {
      throw new Error('Price must be a valid positive number');
    }
    return num;
  }),
  categoryId: z.string().uuid('Valid Category UUID is required'),
  imageUrl: z.string().optional().nullable(),
});

export const updateProductSchema = z.object({
  name: z.string().min(1).max(255).trim().optional(),
  price: z.union([z.string(), z.number()]).optional().transform((val) => {
    if (val === undefined) return undefined;
    const num = typeof val === 'string' ? parseFloat(val) : val;
    if (isNaN(num) || num < 0) {
      throw new Error('Price must be a valid positive number');
    }
    return num;
  }),
  categoryId: z.string().uuid('Valid Category UUID is required').optional(),
  imageUrl: z
    .string()
    .optional()
    .nullable()
    .transform((val) => (val === '' || val === 'null' ? null : val)),
  removeImage: z
    .union([z.boolean(), z.string()])
    .optional()
    .transform((val) => val === true || val === 'true'),
});

export const productParamSchema = z.object({
  id: z.string().uuid('Invalid product UUID'),
});

export type QueryProductsDto = z.infer<typeof queryProductsSchema>;
export type CreateProductDto = z.infer<typeof createProductSchema>;
export type UpdateProductDto = z.infer<typeof updateProductSchema>;
