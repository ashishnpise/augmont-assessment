export interface Category {
  id: string;
  name: string;
  createdAt?: string;
  updatedAt?: string;
  productCount?: number;
}

export interface CreateCategoryPayload {
  name: string;
}

export interface UpdateCategoryPayload {
  name?: string;
}

export interface CategoryQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  sortBy?: 'name' | 'createdAt' | 'updatedAt';
  sortOrder?: 'ASC' | 'DESC';
}

export interface CategoryApiResponse<T> {
  success: boolean;
  data: T | { categories?: T; category?: T } | any;
  message?: string;
}
