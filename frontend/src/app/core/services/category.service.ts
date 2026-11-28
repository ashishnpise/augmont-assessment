import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  Category,
  CategoryQueryParams,
  CreateCategoryPayload,
  UpdateCategoryPayload,
  CategoryApiResponse
} from '../models/category.model';
import { PaginatedResponse } from '../models/pagination.model';

@Injectable({ providedIn: 'root' })
export class CategoryService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/categories`;

  getCategories(): Observable<any> {
    return this.http.get<any>(this.apiUrl).pipe(
      map(res => {
        let result: Category[] = [];
        if (!res) {
          result = [];
        } else if (Array.isArray(res)) {
          result = res;
        } else if (Array.isArray(res.data)) {
          result = res.data;
        } else if (Array.isArray((res.data as any)?.categories)) {
          result = (res.data as any).categories;
        } else if (Array.isArray((res as any)?.categories)) {
          result = (res as any).categories;
        }
        try {
          (result as any).data = result;
          (result as any).success = true;
        } catch {
          // ignore
        }
        return result;
      })
    );
  }

  getCategoriesPaginated(params?: CategoryQueryParams): Observable<PaginatedResponse<Category>> {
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
      if (params.sortBy) {
        httpParams = httpParams.set('sortBy', params.sortBy);
      }
      if (params.sortOrder) {
        httpParams = httpParams.set('sortOrder', params.sortOrder);
      }
    }

    return this.http.get<PaginatedResponse<Category>>(this.apiUrl, { params: httpParams });
  }

  getCategory(id: string): Observable<CategoryApiResponse<Category>> {
    return this.http.get<CategoryApiResponse<Category>>(`${this.apiUrl}/${id}`);
  }

  createCategory(payload: CreateCategoryPayload): Observable<CategoryApiResponse<Category>> {
    return this.http.post<CategoryApiResponse<Category>>(this.apiUrl, payload);
  }

  updateCategory(id: string, payload: UpdateCategoryPayload): Observable<CategoryApiResponse<Category>> {
    return this.http.put<CategoryApiResponse<Category>>(`${this.apiUrl}/${id}`, payload);
  }

  deleteCategory(id: string): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.apiUrl}/${id}`);
  }
}
