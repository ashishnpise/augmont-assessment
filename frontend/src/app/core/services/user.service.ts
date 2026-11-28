import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  User,
  UserQueryParams,
  CreateUserPayload,
  UpdateUserPayload,
  UserApiResponse,
} from '../models/user.model';
import { PaginatedResponse } from '../models/pagination.model';

@Injectable({ providedIn: 'root' })
export class UserService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/users`;

  getUsers(params?: UserQueryParams): Observable<PaginatedResponse<User>> {
    let httpParams = new HttpParams();

    if (params) {
      if (params.page !== undefined && params.page !== null) {
        httpParams = httpParams.set('page', params.page.toString());
      }
      if (params.limit !== undefined && params.limit !== null) {
        httpParams = httpParams.set('limit', params.limit.toString());
      }
      if (params.search && params.search.trim()) {
        httpParams = httpParams.set('search', params.search.trim());
      }
      if (params.role) {
        httpParams = httpParams.set('role', params.role);
      }
    }

    return this.http.get<PaginatedResponse<User>>(this.apiUrl, { params: httpParams });
  }

  getUser(id: string): Observable<UserApiResponse<{ user: User }>> {
    return this.http.get<UserApiResponse<{ user: User }>>(`${this.apiUrl}/${id}`);
  }

  createUser(payload: CreateUserPayload): Observable<UserApiResponse<{ user: User }>> {
    return this.http.post<UserApiResponse<{ user: User }>>(this.apiUrl, payload);
  }

  updateUser(id: string, payload: UpdateUserPayload): Observable<UserApiResponse<{ user: User }>> {
    return this.http.put<UserApiResponse<{ user: User }>>(`${this.apiUrl}/${id}`, payload);
  }

  deleteUser(id: string): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.apiUrl}/${id}`);
  }
}

