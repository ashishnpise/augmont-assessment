import { z } from 'zod';

export const queryUsersSchema = z.object({
  page: z
    .string()
    .optional()
    .default('1')
    .transform((val) => Math.max(1, parseInt(val, 10) || 1)),
  limit: z
    .string()
    .optional()
    .default('10')
    .transform((val) => Math.min(100, Math.max(1, parseInt(val, 10) || 10))),
  search: z
    .string()
    .optional()
    .default('')
    .transform((val) => val.trim()),
  role: z
    .enum(['ADMIN', 'USER', ''])
    .optional()
    .transform((val) => (val === 'ADMIN' || val === 'USER' ? val : undefined)),
});

export const createUserSchema = z.object({
  email: z.string().email('Valid email address required').trim().toLowerCase(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters in length')
    .max(100, 'Password cannot exceed 100 characters'),
  role: z.enum(['ADMIN', 'USER']).optional().default('USER'),
});

export const updateUserSchema = z.object({
  email: z.string().email('Valid email address required').trim().toLowerCase().optional(),
  password: z
    .string()
    .min(6, 'Password must be at least 6 characters in length')
    .max(100, 'Password cannot exceed 100 characters')
    .optional(),
  role: z.enum(['ADMIN', 'USER']).optional(),
});

export const userParamSchema = z.object({
  id: z.string().uuid('Invalid user UUID'),
});

export type QueryUsersDto = z.infer<typeof queryUsersSchema>;
export type CreateUserDto = z.infer<typeof createUserSchema>;
export type UpdateUserDto = z.infer<typeof updateUserSchema>;

