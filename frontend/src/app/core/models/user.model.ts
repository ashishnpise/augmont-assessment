export type UserRole = 'ADMIN' | 'USER';

export interface User {
  id: string;
  email: string;
  role: UserRole;
  createdAt?: string;
  updatedAt?: string;
}

export interface AuthResponse {
  success: boolean;
  accessToken?: string;
  user?: User;
  data?: {
    accessToken?: string;
    token?: string;
    user?: User;
  };
  message?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface UserQueryParams {
  page?: number;
  limit?: number;
  search?: string;
  role?: UserRole | '';
}

export interface CreateUserPayload {
  email: string;
  password: string;
  role: UserRole;
}

export interface UpdateUserPayload {
  email?: string;
  password?: string;
  role?: UserRole;
}

export interface UserApiResponse<T> {
  success: boolean;
  data: T;
  message?: string;
}
