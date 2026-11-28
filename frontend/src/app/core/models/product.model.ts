import { Category } from './category.model';

export interface ProductUserAudit {
  id: string;
  email: string;
}

export interface Product {
  id: string;
  name: string;
  price: number;
  categoryId: string;
  imageUrl?: string | null;
  createdBy?: string;
  updatedBy?: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
  category?: Category;
  creator?: ProductUserAudit;
  updater?: ProductUserAudit;
}

export interface ProductQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: string;
  sortOrder?: 'ASC' | 'DESC';
  order?: 'ASC' | 'DESC';
  categoryId?: string;
}

export interface ProductApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}
