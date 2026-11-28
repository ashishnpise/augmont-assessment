import { Component, inject, signal, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CategoryService } from '../../../core/services/category.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Category, CategoryQueryParams } from '../../../core/models/category.model';
import { CategoryModalComponent } from '../category-modal/category-modal.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { buildPaginationTokens, parsePositiveInt } from '../../../shared/utils/pagination.util';

@Component({
  selector: 'app-category-list',
  standalone: true,
  imports: [DatePipe, FormsModule, CategoryModalComponent, ConfirmDialogComponent],
  template: `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      
      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <h1 class="text-2xl font-bold text-slate-900 tracking-tight">Product Categories</h1>
          <p class="text-sm text-slate-500 mt-1">Manage catalog categories and taxonomies</p>
        </div>
        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="categoriesResource.reload()"
            [disabled]="categoriesResource.isLoading()"
            class="btn-secondary"
          >
            Refresh
          </button>
          <button
            type="button"
            (click)="openCreateModal()"
            class="btn-primary"
          >
            <svg class="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            Add Category
          </button>
        </div>
      </div>

      <!-- Filters & Search Toolbar -->
      <div class="card p-4">
        <form (ngSubmit)="submitSearch()" class="flex flex-col md:flex-row md:items-center gap-3">
          <div class="relative flex-1">
            <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
            </div>
            <input
              type="text"
              name="categorySearchInput"
              class="form-input pl-9"
              placeholder="Search categories by name..."
              [(ngModel)]="searchInput"
            />
          </div>

          <div class="w-full md:w-52">
            <select
              name="categorySortBy"
              class="form-input"
              aria-label="Sort categories"
              [ngModel]="sortKey()"
              (ngModelChange)="onSortChange($event)"
            >
              <option value="createdAt:DESC">Newest First</option>
              <option value="createdAt:ASC">Oldest First</option>
              <option value="name:ASC">Name (A → Z)</option>
              <option value="name:DESC">Name (Z → A)</option>
            </select>
          </div>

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

      <!-- Content Area -->
      @if (categoriesResource.isLoading()) {
        <div class="flex flex-col items-center justify-center py-16 text-slate-500">
          <div class="spinner"></div>
          <p class="mt-3 text-sm font-medium">Loading categories...</p>
        </div>
      } @else if (categoriesResource.error()) {
        <div class="card p-12 text-center border-red-200 bg-red-50/50">
          <h3 class="text-base font-semibold text-red-900">Failed to load categories</h3>
          <p class="mt-1 text-sm text-red-600">There was an issue retrieving categories from the server.</p>
          <button
            type="button"
            (click)="categoriesResource.reload()"
            class="mt-4 btn-primary"
          >
            Retry Fetch
          </button>
        </div>
      } @else if (categories().length === 0 && !searchTerm()) {
        <div class="card p-12 text-center">
          <div class="mx-auto w-12 h-12 rounded-xl bg-slate-100 flex items-center justify-center text-slate-400">
            <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
          </div>
          <h3 class="mt-3 text-base font-semibold text-slate-900">No categories found</h3>
          <p class="mt-1 text-sm text-slate-500">Create your first product category to get started.</p>
          <button
            type="button"
            (click)="openCreateModal()"
            class="mt-4 btn-primary"
          >
            Add Category
          </button>
        </div>
      } @else {
        <div class="card overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Category Name</th>
                <th>UUIDv7</th>
                <th>Products Linked</th>
                <th>Created Date</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (cat of categories(); track cat.id) {
                <tr
                  class="hover:bg-slate-50 transition-colors cursor-pointer"
                  tabindex="0"
                  (click)="navigateToCategoryProducts(cat)"
                  (keydown.enter)="navigateToCategoryProducts(cat)"
                >
                  <td class="font-semibold text-slate-900">
                    {{ cat.name }}
                  </td>
                  <td>
                    <code class="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                      {{ cat.id }}
                    </code>
                  </td>
                  <td>
                    <span class="badge-category">
                      {{ cat.productCount ?? 0 }} items
                    </span>
                  </td>
                  <td class="text-xs text-slate-500">
                    {{ cat.createdAt | date:'mediumDate' }}
                  </td>
                  <td class="text-right">
                    <div
                      class="inline-flex items-center gap-1"
                      (click)="$event.stopPropagation()"
                      (keydown.enter)="$event.stopPropagation()"
                    >
                      <!-- Edit Button (Available to Admin & Standard User) -->
                      <button
                        type="button"
                        (click)="openEditModal(cat)"
                        class="btn-icon text-slate-600 hover:text-brand-600"
                        title="Edit Category"
                      >
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>

                      <!-- Role-Aware Delete Button (Admin Only) -->
                      @if (auth.isAdmin()) {
                        <button
                          type="button"
                          (click)="promptDelete(cat)"
                          class="btn-icon text-slate-600 hover:text-red-600"
                          title="Delete Category (Admin Only)"
                        >
                          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                          </svg>
                        </button>
                      }
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="5" class="px-4 py-12 text-center text-slate-500">
                    <p class="text-sm font-medium">No categories match "{{ searchTerm() }}".</p>
                    <p class="text-xs text-slate-400 mt-1">Try clearing your search term.</p>
                  </td>
                </tr>
              }
            </tbody>
          </table>

          <!-- Server-Side Pagination Footer -->
          <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-sm text-slate-600">
            <div class="flex flex-wrap items-center gap-3">
              <span>
                Showing page <strong class="text-slate-900">{{ page() }}</strong> of
                <strong class="text-slate-900">{{ totalPages() }}</strong>
                ({{ totalCount() }} total {{ totalCount() === 1 ? 'category' : 'categories' }})
              </span>

              <div class="inline-flex items-center gap-1.5">
                <label for="categoryLimitSelect" class="text-xs text-slate-500">Items Per Page:</label>
                <select
                  id="categoryLimitSelect"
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
                <label for="categoryJumpPage" class="text-xs text-slate-500">Go to:</label>
                <input
                  id="categoryJumpPage"
                  name="categoryJumpPage"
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

      <!-- Category Modal -->
      <app-category-modal
        [isOpen]="modalOpen()"
        [category]="selectedCategory()"
        (saved)="onModalSaved()"
        (closed)="closeModal()"
      />

      <!-- Confirm Delete Dialog -->
      <app-confirm-dialog
        [isOpen]="confirmDialogOpen()"
        title="Delete Category"
        [message]="deleteMessage()"
        confirmLabel="Delete"
        (confirmed)="executeDelete()"
        (cancelled)="cancelDelete()"
      />

    </div>
  `
})
export class CategoryListComponent {
  private categoryService = inject(CategoryService);
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  private initialParams = this.route.snapshot.queryParamMap;
  page = signal<number>(parsePositiveInt(this.initialParams.get('page'), 1));
  limit = signal<number>(parsePositiveInt(this.initialParams.get('limit'), 10, 100));
  searchTerm = signal<string>(this.initialParams.get('search') ?? '');
  searchInput = this.searchTerm();
  sortBy = signal<'name' | 'createdAt' | 'updatedAt'>(
    this.parseSortBy(this.initialParams.get('sortBy'))
  );
  sortOrder = signal<'ASC' | 'DESC'>(
    this.initialParams.get('sortOrder')?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC'
  );
  sortKey = computed(() => `${this.sortBy()}:${this.sortOrder()}`);
  jumpPageInput = this.page();

  categoriesResource = rxResource({
    params: () =>
      ({
        page: this.page(),
        limit: this.limit(),
        search: this.searchTerm(),
        sortBy: this.sortBy(),
        sortOrder: this.sortOrder(),
      }) as CategoryQueryParams,
    stream: ({ params }) => this.categoryService.getCategoriesPaginated(params),
  });

  categories = computed<Category[]>(() => {
    const val = this.categoriesResource.value();
    if (!val) return [];
    if (Array.isArray(val.data)) return val.data;
    if (Array.isArray((val.data as any)?.categories)) return (val.data as any).categories;
    return [];
  });

  totalCount = computed(() => this.categoriesResource.value()?.pagination?.total ?? 0);
  totalPages = computed(() => Math.max(1, this.categoriesResource.value()?.pagination?.totalPages ?? 1));
  visiblePages = computed(() => buildPaginationTokens(this.page(), this.totalPages()));

  // Modal State
  modalOpen = signal<boolean>(false);
  selectedCategory = signal<Category | null>(null);

  // Delete State
  confirmDialogOpen = signal<boolean>(false);
  categoryToDelete = signal<Category | null>(null);
  deleteMessage = signal<string>('');

  constructor() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.applyQueryParams(params);
      });
  }

  private parseSortBy(raw: string | null): 'name' | 'createdAt' | 'updatedAt' {
    if (raw === 'name' || raw === 'createdAt' || raw === 'updatedAt') {
      return raw;
    }
    return 'createdAt';
  }

  private applyQueryParams(params: ParamMap): void {
    const nextPage = parsePositiveInt(params.get('page'), 1);
    const nextLimit = parsePositiveInt(params.get('limit'), 10, 100);
    const nextSearch = params.get('search') ?? '';
    const nextSortBy = this.parseSortBy(params.get('sortBy'));
    const nextSortOrder: 'ASC' | 'DESC' =
      params.get('sortOrder')?.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    this.page.set(nextPage);
    this.jumpPageInput = nextPage;
    this.limit.set(nextLimit);
    this.searchTerm.set(nextSearch);
    this.searchInput = nextSearch;
    this.sortBy.set(nextSortBy);
    this.sortOrder.set(nextSortOrder);
  }

  private syncUrlQueryParams(overrides?: {
    page?: number;
    limit?: number;
    search?: string;
    sortBy?: 'name' | 'createdAt' | 'updatedAt';
    sortOrder?: 'ASC' | 'DESC';
  }): void {
    const nextPage = overrides?.page ?? this.page();
    const nextLimit = overrides?.limit ?? this.limit();
    const nextSearch = (overrides?.search ?? this.searchTerm()).trim();
    const nextSortBy = overrides?.sortBy ?? this.sortBy();
    const nextSortOrder = overrides?.sortOrder ?? this.sortOrder();

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: nextPage > 1 ? nextPage : null,
        limit: nextLimit !== 10 ? nextLimit : null,
        search: nextSearch || null,
        sortBy: nextSortBy !== 'createdAt' ? nextSortBy : null,
        sortOrder: nextSortOrder !== 'DESC' ? nextSortOrder : null,
      },
      queryParamsHandling: 'merge',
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

  onSortChange(value: string): void {
    const [rawBy, rawOrder] = value.split(':');
    const nextSortBy = this.parseSortBy(rawBy);
    const nextSortOrder: 'ASC' | 'DESC' = rawOrder === 'ASC' ? 'ASC' : 'DESC';
    this.sortBy.set(nextSortBy);
    this.sortOrder.set(nextSortOrder);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ sortBy: nextSortBy, sortOrder: nextSortOrder, page: 1 });
  }

  onLimitChange(newLimit: number): void {
    const normalized = Math.min(100, Math.max(1, Number(newLimit) || 10));
    this.limit.set(normalized);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ limit: normalized, page: 1 });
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

  navigateToCategoryProducts(category: Category): void {
    this.router.navigate(['/products'], {
      queryParams: { category: category.name }
    });
  }

  openCreateModal(): void {
    this.selectedCategory.set(null);
    this.modalOpen.set(true);
  }

  openEditModal(category: Category): void {
    this.selectedCategory.set(category);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
    this.selectedCategory.set(null);
  }

  onModalSaved(): void {
    this.closeModal();
    this.categoriesResource.reload();
  }

  promptDelete(category: Category): void {
    this.categoryToDelete.set(category);
    this.deleteMessage.set(`Are you sure you want to delete category "${category.name}"? Products linked to this category may be affected.`);
    this.confirmDialogOpen.set(true);
  }

  cancelDelete(): void {
    this.confirmDialogOpen.set(false);
    this.categoryToDelete.set(null);
  }

  executeDelete(): void {
    const cat = this.categoryToDelete();
    if (!cat) return;

    this.categoryService.deleteCategory(cat.id).subscribe({
      next: () => {
        this.toast.showSuccess(`Category "${cat.name}" deleted successfully.`);
        this.cancelDelete();
        this.categoriesResource.reload();
      },
      error: () => {
        this.cancelDelete();
      }
    });
  }
}
