import { Component, inject, signal, computed } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { UserService } from '../../../core/services/user.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { User, UserQueryParams, UserRole } from '../../../core/models/user.model';
import { UserModalComponent } from '../user-modal/user-modal.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { buildPaginationTokens, parsePositiveInt } from '../../../shared/utils/pagination.util';

@Component({
  selector: 'app-user-list',
  standalone: true,
  imports: [DatePipe, FormsModule, UserModalComponent, ConfirmDialogComponent],
  template: `
    <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">

      <!-- Header -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div class="flex items-center gap-2">
            <h1 class="text-2xl font-bold text-slate-900 tracking-tight">User &amp; Admin Management</h1>
            <span class="badge-admin">Admin Panel</span>
          </div>
          <p class="text-sm text-slate-500 mt-1">
            Create, update, and manage Standard User and Administrator accounts
          </p>
        </div>

        <div class="flex items-center gap-3">
          <button
            type="button"
            (click)="usersResource.reload()"
            [disabled]="usersResource.isLoading()"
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
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M18 9v3m0 0v3m0-3h3m-3 0h-3m-2-5a4 4 0 11-8 0 4 4 0 018 0zM3 20a6 6 0 0112 0v1H3v-1z" />
            </svg>
            Add User / Admin
          </button>
        </div>
      </div>

      <!-- Filters Toolbar -->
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
              name="userSearchInput"
              class="form-input pl-9"
              placeholder="Search by email..."
              [(ngModel)]="searchInput"
            />
          </div>

          <div class="w-full md:w-64">
            <select
              name="userRoleFilter"
              class="form-input"
              aria-label="Filter by role"
              [ngModel]="roleFilter()"
              (ngModelChange)="onRoleFilterChange($event)"
            >
              <option value="">All Roles</option>
              <option value="ADMIN">Administrators (ADMIN)</option>
              <option value="USER">Standard Users (USER)</option>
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
      @if (usersResource.isLoading()) {
        <div class="card p-12 flex flex-col items-center justify-center text-slate-500">
          <div class="spinner"></div>
          <p class="mt-3 text-sm font-medium">Loading users...</p>
        </div>
      } @else if (usersResource.error()) {
        <div class="card p-10 text-center border-red-200 bg-red-50/50">
          <h3 class="text-base font-semibold text-red-900">Failed to load user accounts</h3>
          <p class="mt-1 text-sm text-red-600">Unable to retrieve users from the server.</p>
          <button
            type="button"
            (click)="usersResource.reload()"
            class="mt-4 btn-primary text-xs"
          >
            Retry
          </button>
        </div>
      } @else {
        <div class="card overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>UUIDv7</th>
                <th>Created At</th>
                <th>Updated At</th>
                <th class="text-right">Actions</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100">
              @for (item of users(); track item.id) {
                <tr class="hover:bg-slate-50 transition-colors">
                  <td>
                    <div class="flex items-center gap-2">
                      <span class="font-semibold text-slate-900">{{ item.email }}</span>
                      @if (item.id === auth.currentUser()?.id) {
                        <span class="text-[11px] px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 font-medium border border-slate-200">
                          You
                        </span>
                      }
                    </div>
                  </td>

                  <td>
                    @if (item.role === 'ADMIN') {
                      <span class="badge-admin">ADMIN</span>
                    } @else {
                      <span class="badge-user">USER</span>
                    }
                  </td>

                  <td>
                    <code class="text-xs font-mono bg-slate-100 px-1.5 py-0.5 rounded text-slate-600">
                      {{ item.id }}
                    </code>
                  </td>

                  <td class="text-xs text-slate-500">
                    {{ item.createdAt | date:'medium' }}
                  </td>

                  <td class="text-xs text-slate-500">
                    {{ item.updatedAt | date:'medium' }}
                  </td>

                  <td class="text-right">
                    <div class="inline-flex items-center gap-1">
                      <button
                        type="button"
                        (click)="openEditModal(item)"
                        class="btn-icon text-slate-600 hover:text-brand-600"
                        title="Edit User"
                      >
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                        </svg>
                      </button>

                      <button
                        type="button"
                        (click)="promptDelete(item)"
                        [disabled]="item.id === auth.currentUser()?.id"
                        class="btn-icon text-slate-600 hover:text-red-600 disabled:opacity-40 disabled:cursor-not-allowed"
                        [title]="item.id === auth.currentUser()?.id ? 'You cannot delete your own active account' : 'Delete User'"
                      >
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    </div>
                  </td>
                </tr>
              } @empty {
                <tr>
                  <td colspan="6" class="px-4 py-12 text-center text-slate-500">
                    <p class="text-sm font-medium">No user accounts match your filters.</p>
                    <p class="text-xs text-slate-400 mt-1">Try clearing your search or role filter.</p>
                  </td>
                </tr>
              }
            </tbody>
          </table>

          <!-- Pagination Footer -->
          <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-sm text-slate-600">
            <div class="flex flex-wrap items-center gap-3">
              <span>
                Showing page <strong class="text-slate-900">{{ page() }}</strong> of
                <strong class="text-slate-900">{{ totalPages() }}</strong>
                ({{ totalCount() }} total {{ totalCount() === 1 ? 'user' : 'users' }})
              </span>

              <div class="inline-flex items-center gap-1.5">
                <label for="userLimitSelect" class="text-xs text-slate-500">Items Per Page:</label>
                <select
                  id="userLimitSelect"
                  class="form-select-compact"
                  aria-label="Items Per Page"
                  [ngModel]="limit()"
                  (ngModelChange)="onLimitChange($event)"
                >
                  <option [ngValue]="10">10</option>
                  <option [ngValue]="20">20</option>
                  <option [ngValue]="50">50</option>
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
            </div>
          </div>
        </div>
      }

      <!-- Create / Edit User Modal -->
      <app-user-modal
        [isOpen]="modalOpen()"
        [user]="selectedUser()"
        [currentUserId]="auth.currentUser()?.id ?? null"
        (saved)="onModalSaved()"
        (closed)="closeModal()"
      />

      <!-- Confirm Delete Dialog -->
      <app-confirm-dialog
        [isOpen]="confirmDialogOpen()"
        title="Delete User Account"
        [message]="deleteMessage()"
        confirmLabel="Delete"
        (confirmed)="executeDelete()"
        (cancelled)="cancelDelete()"
      />
    </div>
  `
})
export class UserListComponent {
  private userService = inject(UserService);
  protected auth = inject(AuthService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  private initialParams = this.route.snapshot.queryParamMap;
  page = signal<number>(parsePositiveInt(this.initialParams.get('page'), 1));
  limit = signal<number>(parsePositiveInt(this.initialParams.get('limit'), 10, 100));
  searchTerm = signal<string>(this.initialParams.get('search') ?? '');
  searchInput = this.searchTerm();
  roleFilter = signal<UserRole | ''>(this.parseRoleParam(this.initialParams.get('role')));

  usersResource = rxResource({
    params: () =>
      ({
        page: this.page(),
        limit: this.limit(),
        search: this.searchTerm(),
        role: this.roleFilter(),
      }) as UserQueryParams,
    stream: ({ params }) => this.userService.getUsers(params),
  });

  users = computed<User[]>(() => {
    const val = this.usersResource.value();
    return Array.isArray(val?.data) ? val.data : [];
  });

  totalCount = computed(() => this.usersResource.value()?.pagination?.total ?? 0);
  totalPages = computed(() => Math.max(1, this.usersResource.value()?.pagination?.totalPages ?? 1));
  visiblePages = computed(() => buildPaginationTokens(this.page(), this.totalPages()));

  modalOpen = signal<boolean>(false);
  selectedUser = signal<User | null>(null);

  confirmDialogOpen = signal<boolean>(false);
  userToDelete = signal<User | null>(null);
  deleteMessage = signal<string>('');

  constructor() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.applyQueryParams(params);
      });
  }

  private parseRoleParam(raw: string | null): UserRole | '' {
    const upper = raw?.toUpperCase();
    return upper === 'ADMIN' || upper === 'USER' ? upper : '';
  }

  private applyQueryParams(params: ParamMap): void {
    this.page.set(parsePositiveInt(params.get('page'), 1));
    this.limit.set(parsePositiveInt(params.get('limit'), 10, 100));
    const nextSearch = params.get('search') ?? '';
    this.searchTerm.set(nextSearch);
    this.searchInput = nextSearch;
    this.roleFilter.set(this.parseRoleParam(params.get('role')));
  }

  private syncUrlQueryParams(overrides?: {
    page?: number;
    limit?: number;
    search?: string;
    role?: UserRole | '';
  }): void {
    const nextPage = overrides?.page ?? this.page();
    const nextLimit = overrides?.limit ?? this.limit();
    const nextSearch = (overrides?.search ?? this.searchTerm()).trim();
    const nextRole = overrides?.role ?? this.roleFilter();

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: nextPage > 1 ? nextPage : null,
        limit: nextLimit !== 10 ? nextLimit : null,
        search: nextSearch || null,
        role: nextRole || null,
      },
      queryParamsHandling: 'merge',
    });
  }

  submitSearch(): void {
    const trimmed = this.searchInput.trim();
    this.searchInput = trimmed;
    this.searchTerm.set(trimmed);
    this.page.set(1);
    this.syncUrlQueryParams({ search: trimmed, page: 1 });
  }

  clearSearch(): void {
    this.searchInput = '';
    if (this.searchTerm()) {
      this.searchTerm.set('');
      this.page.set(1);
      this.syncUrlQueryParams({ search: '', page: 1 });
    }
  }

  onRoleFilterChange(role: UserRole | ''): void {
    this.roleFilter.set(role);
    this.page.set(1);
    this.syncUrlQueryParams({ role, page: 1 });
  }

  onLimitChange(newLimit: number): void {
    const normalized = Math.min(100, Math.max(1, Number(newLimit) || 10));
    this.limit.set(normalized);
    this.page.set(1);
    this.syncUrlQueryParams({ limit: normalized, page: 1 });
  }

  setPage(p: number): void {
    const target = Math.min(Math.max(1, Math.floor(p)), this.totalPages());
    this.page.set(target);
    this.syncUrlQueryParams({ page: target });
  }

  openCreateModal(): void {
    this.selectedUser.set(null);
    this.modalOpen.set(true);
  }

  openEditModal(user: User): void {
    this.selectedUser.set(user);
    this.modalOpen.set(true);
  }

  closeModal(): void {
    this.modalOpen.set(false);
    this.selectedUser.set(null);
  }

  onModalSaved(): void {
    this.closeModal();
    this.usersResource.reload();
  }

  promptDelete(user: User): void {
    if (user.id === this.auth.currentUser()?.id) {
      this.toast.showError('You cannot delete your own active account.');
      return;
    }
    this.userToDelete.set(user);
    this.deleteMessage.set(
      `Are you sure you want to delete user "${user.email}" (${user.role})? This will revoke their access immediately.`
    );
    this.confirmDialogOpen.set(true);
  }

  cancelDelete(): void {
    this.confirmDialogOpen.set(false);
    this.userToDelete.set(null);
  }

  executeDelete(): void {
    const target = this.userToDelete();
    if (!target) return;

    this.userService.deleteUser(target.id).subscribe({
      next: () => {
        this.toast.showSuccess(`User "${target.email}" deleted successfully.`);
        this.cancelDelete();
        this.usersResource.reload();
      },
      error: () => {
        this.cancelDelete();
      }
    });
  }
}

