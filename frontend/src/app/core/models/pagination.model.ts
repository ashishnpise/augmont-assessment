export interface PaginationMetadata {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PaginatedResponse<T> {
  success?: boolean;
  data?: T[] | { products?: T[]; pagination?: PaginationMetadata } | any;
  pagination?: PaginationMetadata;
  message?: string;
}
