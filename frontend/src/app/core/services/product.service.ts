import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Product, ProductQueryParams, ProductApiResponse } from '../models/product.model';
import { PaginatedResponse } from '../models/pagination.model';

export type { ProductQueryParams, Product, ProductApiResponse };

@Injectable({ providedIn: 'root' })
export class ProductService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/products`;

  getProducts(params?: ProductQueryParams): Observable<PaginatedResponse<Product>> {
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
      const sortOrder = params.sortOrder || params.order;
      if (sortOrder) {
        httpParams = httpParams.set('sortOrder', sortOrder);
      }
      if (params.categoryId) {
        httpParams = httpParams.set('categoryId', params.categoryId);
      }
    }

    return this.http.get<PaginatedResponse<Product>>(this.apiUrl, { params: httpParams });
  }

  getProduct(id: string): Observable<ProductApiResponse<Product>> {
    return this.http.get<ProductApiResponse<Product>>(`${this.apiUrl}/${id}`);
  }

  createProduct(formData: FormData): Observable<ProductApiResponse<Product>> {
    return this.http.post<ProductApiResponse<Product>>(this.apiUrl, formData);
  }

  updateProduct(id: string, formData: FormData): Observable<ProductApiResponse<Product>> {
    return this.http.put<ProductApiResponse<Product>>(`${this.apiUrl}/${id}`, formData);
  }

  deleteProduct(id: string): Observable<{ success: boolean; message: string }> {
    return this.http.delete<{ success: boolean; message: string }>(`${this.apiUrl}/${id}`);
  }
}
