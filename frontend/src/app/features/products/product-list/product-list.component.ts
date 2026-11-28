import { Component, inject, signal, computed, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ProductService } from '../../../core/services/product.service';
import { CategoryService } from '../../../core/services/category.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Product, ProductQueryParams } from '../../../core/models/product.model';
import { Category } from '../../../core/models/category.model';
import { ProductFormModalComponent } from '../product-form-modal/product-form-modal.component';
import { ProductDetailModalComponent } from '../product-detail-modal/product-detail-modal.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { IndianNumberPipe } from '../../../shared/pipes/indian-number.pipe';
import { buildPaginationTokens, parsePositiveInt } from '../../../shared/utils/pagination.util';

@Component({
  selector: 'app-product-list',
  standalone: true,
  imports: [
    FormsModule,
    DatePipe,
    IndianNumberPipe,
    ProductFormModalComponent,
    ProductDetailModalComponent,
    ConfirmDialogComponent
  ],
  template: `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      
      <!-- Top Action Bar -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 tracking-tight">Product Catalog</h1>
          <p class="text-sm text-slate-500 mt-1">
            Browse, manage, and filter products with real-time reactive signals
          </p>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="openCreateModal()"
            class="btn-primary"
          >
            <svg class="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            Add Product
          </button>
        </div>
      </div>

      <!-- Filters & Search Toolbar -->
      <div class="card p-4">
        <form (ngSubmit)="submitSearch()" class="flex flex-col md:flex-row md:items-center gap-3">
          
          <!-- Search Input -->
          <div class="relative flex-1">
            <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              name="productSearchInput"
              class="form-input pl-9"
              placeholder="Search product or category..."
              [(ngModel)]="searchInput"
            />
          </div>

          <!-- Category Filter -->
          <div class="w-full md:w-64">
            <select
              name="categoryFilter"
              class="form-input"
              [ngModel]="selectedCategoryId()"
              (ngModelChange)="onCategoryChange($event)"
            >
              <option value="">All Categories</option>
              @for (cat of categories(); track cat.id) {
                <option [value]="cat.id">{{ cat.name }}</option>
              }
            </select>
          </div>

          <!-- Search & Clear Actions (on right side of category dropdown) -->
          <div class="flex items-center gap-2 shrink-0">
            <button type="submit" class="btn-primary">
              Search
            </button>

            @if (searchInput || searchTerm()) {
              <button
                type="button"
                (click)="clearSearch()"
                class="btn-secondary"
              >
                Clear
              </button>
            }
          </div>

        </form>
      </div>

      <!-- Reactive Catalog Content via rxResource -->
      @if (productsResource.isLoading()) {
        <div class="flex flex-col items-center justify-center py-20 text-slate-500">
          <div class="spinner"></div>
          <p class="mt-3 text-sm font-medium">Fetching catalog data...</p>
        </div>
      } @else if (productsResource.error()) {
        <div class="card p-12 text-center border-red-200 bg-red-50/50">
          <div class="mx-auto w-12 h-12 rounded-xl bg-red-100 flex items-center justify-center text-red-600">
            <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
          </div>
          <h3 class="mt-3 text-base font-semibold text-red-900">Failed to load product catalog</h3>
          <p class="mt-1 text-sm text-red-600">There was an issue retrieving the products from the server.</p>
          <button
            type="button"
            (click)="productsResource.reload()"
            class="mt-4 btn-primary"
          >
            Retry Fetch
          </button>
        </div>
      } @else {
        <div class="card overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th class="w-16">Image</th>
                <th>Product Name</th>
                <th>Category</th>
                <th>
                  <button
                    type="button"
                    (click)="togglePriceSort()"
                    class="group inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-brand-600 hover:text-brand-700 focus:outline-none"
                    title="Sort by Price"
                  >
                    <span>Price</span>
                    <span class="inline-flex flex-col text-[10px] leading-none">
                      <span
                        [class.text-brand-600]="sortOrder() === 'ASC'"
                        [class.text-slate-300]="sortOrder() !== 'ASC'"
                      >▲</span>
                      <span
                        [class.text-brand-600]="sortOrder() === 'DESC'"
                        [class.text-slate-300]="sortOrder() !== 'DESC'"
                      >▼</span>
                    </span>
                  </button>
                </th>
                <th>Created At</th>
                <th>Updated At</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (product of products(); track product.id) {
                <tr
                  class="hover:bg-slate-50 transition-colors cursor-pointer"
                  tabindex="0"
                  (click)="openDetailModal(product)"
                  (keydown.enter)="openDetailModal(product)"
                >
                  <!-- Image Thumbnail -->
                  <td>
                    <div class="w-12 h-12 rounded-lg bg-slate-100 border border-slate-200 overflow-hidden flex items-center justify-center">
                      @if (product.imageUrl) {
                        <img [src]="product.imageUrl" [alt]="product.name" class="w-full h-full object-cover" />
                      } @else {
                        <svg class="w-6 h-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                        </svg>
                      }
                    </div>
                  </td>

                  <!-- Name -->
                  <td>
                    <div class="font-semibold text-slate-900">{{ product.name }}</div>
                  </td>

                  <!-- Category -->
                  <td>
                    <span class="badge-category">
                      {{ product.category?.name || 'Unassigned' }}
                    </span>
                  </td>

                  <!-- Price -->
                  <td>
                    <span class="font-bold text-slate-900">₹{{ product.price | indianNumber }}</span>
                  </td>

                  <!-- Created At -->
                  <td>
                    <span class="text-xs text-slate-600">{{ product.createdAt | date:'medium' }}</span>
                  </td>

                  <!-- Updated At -->
                  <td>
                    <span class="text-xs text-slate-600">{{ product.updatedAt | date:'medium' }}</span>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="px-4 py-12 text-center text-slate-500">
                    <p class="text-sm font-medium">No products match your current filters.</p>
                    <p class="text-xs text-slate-400 mt-1">Try clearing your search term or category filter.</p>
                  </td>
                </tr>
              }
            </tbody>
          </table>

          <!-- Server-Side Pagination Footer -->
          <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-sm text-slate-600">
            <div class="flex flex-wrap items-center gap-3">
              <span>
                Showing page <strong class="text-slate-900">{{ page() }}</strong> of <strong class="text-slate-900">{{ totalPages() }}</strong>
                ({{ totalCount() }} total products)
              </span>

              <div class="inline-flex items-center gap-1.5">
                <label for="productLimitSelect" class="text-xs text-slate-500">Items Per Page:</label>
                <select
                  id="productLimitSelect"
                  class="form-select-compact"
                  aria-label="Items Per Page"
                  [ngModel]="limit()"
                  (ngModelChange)="onLimitChange($event)"
                >
                  <option [ngValue]="10">10</option>
                  <option [ngValue]="20">20</option>
                  <option [ngValue]="50">50</option>
                  <option [ngValue]="100">100</option>
                </select>
              </div>
            </div>

            <div class="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                [disabled]="page() <= 1"
                (click)="setPage(page() - 1)"
                class="btn-secondary text-xs px-3 py-1.5"
              >
                Previous
              </button>

              @for (token of visiblePages(); track token) {
                @if (token === 'ellipsis-left' || token === 'ellipsis-right') {
                  <span class="px-1.5 text-xs text-slate-400 select-none">...</span>
                } @else {
                  <button
                    type="button"
                    (click)="setPage(token)"
                    class="text-xs px-3 py-1.5 rounded-lg font-medium border transition-colors"
                    [class.bg-brand-600]="token === page()"
                    [class.text-white]="token === page()"
                    [class.border-brand-600]="token === page()"
                    [class.bg-white]="token !== page()"
                    [class.text-slate-700]="token !== page()"
                    [class.border-slate-300]="token !== page()"
                    [class.hover:bg-slate-100]="token !== page()"
                  >
                    {{ token }}
                  </button>
                }
              }

              <button
                type="button"
                [disabled]="page() >= totalPages()"
                (click)="setPage(page() + 1)"
                class="btn-secondary text-xs px-3 py-1.5"
              >
                Next
              </button>

              <form (ngSubmit)="jumpToPage()" class="inline-flex items-center gap-1.5 ml-2">
                <label for="productJumpPage" class="text-xs text-slate-500">Go to:</label>
                <input
                  id="productJumpPage"
                  name="productJumpPage"
                  type="number"
                  min="1"
                  [max]="totalPages()"
                  [(ngModel)]="jumpPageInput"
                  class="form-input w-16 py-1 px-2 text-xs text-center"
                />
                <button type="submit" class="btn-secondary text-xs px-2.5 py-1">
                  Go
                </button>
              </form>
            </div>
          </div>
        </div>
      }

      <!-- Modals -->
      <app-product-form-modal
        [isOpen]="formModalOpen()"
        [product]="productToEdit()"
        [categories]="categories()"
        (saved)="onProductSaved()"
        (closed)="closeFormModal()"
      />

      <app-product-detail-modal
        [isOpen]="detailModalOpen()"
        [product]="productForDetail()"
        [canDelete]="auth.isAdmin()"
        (edit)="onEditFromDetail($event)"
        (delete)="onDeleteFromDetail($event)"
        (closed)="closeDetailModal()"
      />

      <app-confirm-dialog
        [isOpen]="confirmDialogOpen()"
        title="Delete Product"
        [message]="deleteMessage()"
        confirmLabel="Delete"
        (confirmed)="executeDelete()"
        (cancelled)="cancelDelete()"
      />

    </div>
  `
})
export class ProductListComponent implements OnInit, OnDestroy {
  private productService = inject(ProductService);
  private categoryService = inject(CategoryService);
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  // Reactive Query Signals (initialized synchronously from URL query params)
  private initialParams = this.route.snapshot.queryParamMap;
  private initialCategoryIdFallback = this.initialParams.get('categoryId') ?? '';
  private pendingCategoryName = signal<string>((this.initialParams.get('category') ?? '').trim());
  private categoriesLoaded = signal<boolean>(false);

  page = signal<number>(parsePositiveInt(this.initialParams.get('page'), 1));
  limit = signal<number>(parsePositiveInt(this.initialParams.get('limit'), 10, 100));
  searchTerm = signal<string>(this.initialParams.get('search') ?? '');
  searchInput = this.searchTerm();
  sortBy = signal<'price'>('price');
  sortOrder = signal<'ASC' | 'DESC'>(
    this.initialParams.get('sortOrder')?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC'
  );
  selectedCategoryId = signal<string>('');
  jumpPageInput = this.page();

  // Categories list for filter and modal
  categories = signal<Category[]>([]);

  // Declarative Data Fetching with rxResource
  productsResource = rxResource({
    params: () => {
      if ((this.pendingCategoryName() || this.initialCategoryIdFallback) && !this.categoriesLoaded()) {
        return undefined;
      }
      return {
        page: this.page(),
        limit: this.limit(),
        search: this.searchTerm(),
        sortBy: this.sortBy(),
        sortOrder: this.sortOrder(),
        categoryId: this.selectedCategoryId() || undefined,
      } as ProductQueryParams;
    },
    stream: ({ params }) => this.productService.getProducts(params)
  });

  // Derived Values from Resource
  products = computed(() => {
    const val = this.productsResource.value();
    if (!val) return [];
    if (Array.isArray(val.data)) return val.data;
    if (Array.isArray((val.data as any)?.products)) return (val.data as any).products;
    return [];
  });
  totalCount = computed(() => this.productsResource.value()?.pagination?.total ?? (this.productsResource.value()?.data as any)?.pagination?.total ?? 0);
  totalPages = computed(() => Math.max(1, this.productsResource.value()?.pagination?.totalPages ?? (this.productsResource.value()?.data as any)?.pagination?.totalPages ?? 1));
  visiblePages = computed(() => buildPaginationTokens(this.page(), this.totalPages()));

  // Modal State
  formModalOpen = signal<boolean>(false);
  productToEdit = signal<Product | null>(null);

  detailModalOpen = signal<boolean>(false);
  productForDetail = signal<Product | null>(null);

  // Confirm Delete State
  confirmDialogOpen = signal<boolean>(false);
  productToDelete = signal<Product | null>(null);
  deleteMessage = signal<string>('');

  constructor() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.applyQueryParams(params);
      });
  }

  ngOnInit(): void {
    this.loadCategories();
  }

  ngOnDestroy(): void {}

  private resolveCategoryIdByName(name: string, list: Category[] = this.categories()): string {
    const normalized = name.trim().toLowerCase();
    if (!normalized) {
      return '';
    }
    const matched = list.find((c) => c.name.trim().toLowerCase() === normalized);
    return matched?.id ?? '';
  }

  private resolveCategoryNameById(id: string, list: Category[] = this.categories()): string {
    if (!id) {
      return '';
    }
    const matched = list.find((c) => c.id === id);
    return matched?.name ?? '';
  }

  private applyQueryParams(params: ParamMap): void {
    const nextPage = parsePositiveInt(params.get('page'), 1);
    const nextLimit = parsePositiveInt(params.get('limit'), 10, 100);
    const nextSearch = params.get('search') ?? '';
    const nextCategoryName = (params.get('category') ?? '').trim();
    const legacyCategoryId = params.get('categoryId') ?? '';
    const nextSortOrder: 'ASC' | 'DESC' =
      params.get('sortOrder')?.toUpperCase() === 'DESC' ? 'DESC' : 'ASC';

    this.page.set(nextPage);
    this.jumpPageInput = nextPage;
    this.limit.set(nextLimit);
    this.searchTerm.set(nextSearch);
    this.searchInput = nextSearch;
    this.sortOrder.set(nextSortOrder);
    this.pendingCategoryName.set(nextCategoryName);

    if (this.categoriesLoaded()) {
      if (nextCategoryName) {
        this.selectedCategoryId.set(this.resolveCategoryIdByName(nextCategoryName));
      } else if (legacyCategoryId) {
        const mappedName = this.resolveCategoryNameById(legacyCategoryId);
        this.selectedCategoryId.set(mappedName ? legacyCategoryId : '');
      } else {
        this.selectedCategoryId.set('');
      }
    }
  }

  private syncUrlQueryParams(overrides?: {
    page?: number;
    limit?: number;
    search?: string;
    categoryId?: string;
    sortOrder?: 'ASC' | 'DESC';
  }): void {
    const nextPage = overrides?.page ?? this.page();
    const nextLimit = overrides?.limit ?? this.limit();
    const nextSearch = (overrides?.search ?? this.searchTerm()).trim();
    const nextCategoryId = overrides?.categoryId ?? this.selectedCategoryId();
    const nextCategoryName = this.resolveCategoryNameById(nextCategoryId);
    const nextSortOrder = overrides?.sortOrder ?? this.sortOrder();

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: nextPage > 1 ? nextPage : null,
        limit: nextLimit !== 10 ? nextLimit : null,
        search: nextSearch || null,
        category: nextCategoryName || null,
        categoryId: null,
        sortOrder: nextSortOrder !== 'ASC' ? nextSortOrder : null,
      },
      queryParamsHandling: 'merge',
    });
  }

  loadCategories(): void {
    this.categoryService.getCategories().subscribe({
      next: (res: any) => {
        const list: Category[] = Array.isArray(res)
          ? res
          : Array.isArray(res?.data)
            ? res.data
            : Array.isArray(res?.data?.categories)
              ? res.data.categories
              : Array.isArray(res?.categories)
                ? res.categories
                : [];
        this.categories.set(list);

        const pendingName = this.pendingCategoryName();
        if (pendingName) {
          this.selectedCategoryId.set(this.resolveCategoryIdByName(pendingName, list));
        } else if (this.initialCategoryIdFallback) {
          const mappedName = this.resolveCategoryNameById(this.initialCategoryIdFallback, list);
          this.selectedCategoryId.set(mappedName ? this.initialCategoryIdFallback : '');
          if (mappedName) {
            this.syncUrlQueryParams({ categoryId: this.initialCategoryIdFallback });
          }
        }
        this.initialCategoryIdFallback = '';
        this.categoriesLoaded.set(true);
      },
      error: () => {
        this.initialCategoryIdFallback = '';
        this.categoriesLoaded.set(true);
      },
    });
  }

  submitSearch(): void {
    const trimmed = this.searchInput.trim();
    this.searchInput = trimmed;
    this.searchTerm.set(trimmed);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ search: trimmed, page: 1 });
  }

  clearSearch(): void {
    this.searchInput = '';
    if (this.searchTerm()) {
      this.searchTerm.set('');
      this.page.set(1);
      this.jumpPageInput = 1;
      this.syncUrlQueryParams({ search: '', page: 1 });
    }
  }

  onCategoryChange(catId: string): void {
    this.selectedCategoryId.set(catId);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ categoryId: catId, page: 1 });
  }

  onLimitChange(newLimit: number): void {
    const normalized = Math.min(100, Math.max(1, Number(newLimit) || 10));
    this.limit.set(normalized);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ limit: normalized, page: 1 });
  }

  togglePriceSort(): void {
    const nextOrder: 'ASC' | 'DESC' = this.sortOrder() === 'ASC' ? 'DESC' : 'ASC';
    this.sortOrder.set(nextOrder);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ sortOrder: nextOrder, page: 1 });
  }

  setPage(p: number): void {
    const target = Math.min(Math.max(1, Math.floor(p)), this.totalPages());
    this.page.set(target);
    this.jumpPageInput = target;
    this.syncUrlQueryParams({ page: target });
  }

  jumpToPage(): void {
    const parsed = Number(this.jumpPageInput);
    if (!Number.isFinite(parsed)) {
      this.jumpPageInput = this.page();
      return;
    }
    this.setPage(parsed);
  }

  openCreateModal(): void {
    this.productToEdit.set(null);
    this.formModalOpen.set(true);
  }

  openEditModal(product: Product): void {
    this.productToEdit.set(product);
    this.formModalOpen.set(true);
  }

  closeFormModal(): void {
    this.formModalOpen.set(false);
    this.productToEdit.set(null);
  }

  onProductSaved(): void {
    this.closeFormModal();
    this.productsResource.reload();
  }

  openDetailModal(product: Product): void {
    this.productForDetail.set(product);
    this.detailModalOpen.set(true);
  }

  closeDetailModal(): void {
    this.detailModalOpen.set(false);
    this.productForDetail.set(null);
  }

  onEditFromDetail(product: Product): void {
    this.closeDetailModal();
    this.openEditModal(product);
  }

  onDeleteFromDetail(product: Product): void {
    this.closeDetailModal();
    this.promptDelete(product);
  }

  promptDelete(product: Product): void {
    this.productToDelete.set(product);
    this.deleteMessage.set(`Are you sure you want to delete "${product.name}"? This action will mark it as soft-deleted.`);
    this.confirmDialogOpen.set(true);
  }

  cancelDelete(): void {
    this.confirmDialogOpen.set(false);
    this.productToDelete.set(null);
  }

  executeDelete(): void {
    const prod = this.productToDelete();
    if (!prod) return;

    this.productService.deleteProduct(prod.id).subscribe({
      next: () => {
        this.toast.showSuccess(`Product "${prod.name}" deleted successfully.`);
        this.cancelDelete();
        this.productsResource.reload();
      },
      error: () => {
        this.cancelDelete();
      }
    });
  }
}
