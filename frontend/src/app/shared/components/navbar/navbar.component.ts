import { Component, inject, signal } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-navbar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
      <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex justify-between h-16 items-center">
          
          <!-- Logo & Brand Title -->
          <div class="flex items-center gap-8">
            <a routerLink="/products" class="flex items-center gap-2.5 text-slate-900 group">
              <div class="w-9 h-9 rounded-lg bg-brand-600 flex items-center justify-center text-white shadow-sm group-hover:bg-brand-700 transition-colors">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                </svg>
              </div>
              <div class="flex flex-col">
                <span class="font-bold text-base tracking-tight text-slate-900 leading-tight">Augmont Catalog</span>
                <span class="text-xs text-slate-500 font-medium">Enterprise Management</span>
              </div>
            </a>

            <!-- Desktop Nav Links -->
            @if (auth.isAuthenticated()) {
              <nav class="hidden md:flex items-center gap-1">
                <a
                  routerLink="/products"
                  routerLinkActive="bg-brand-50 text-brand-700 font-semibold"
                  [routerLinkActiveOptions]="{ exact: false }"
                  class="px-3 py-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  Products
                </a>
                <a
                  routerLink="/categories"
                  routerLinkActive="bg-brand-50 text-brand-700 font-semibold"
                  class="px-3 py-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  Categories
                </a>
                <a
                  routerLink="/bulk-upload"
                  routerLinkActive="bg-brand-50 text-brand-700 font-semibold"
                  class="px-3 py-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  Bulk Upload
                </a>
                <a
                  routerLink="/reports"
                  routerLinkActive="bg-brand-50 text-brand-700 font-semibold"
                  class="px-3 py-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                >
                  Reports
                </a>
                @if (auth.isAdmin()) {
                  <a
                    routerLink="/users"
                    routerLinkActive="bg-brand-50 text-brand-700 font-semibold"
                    class="px-3 py-2 rounded-md text-sm font-medium text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                  >
                    Users
                  </a>
                }
              </nav>
            }
          </div>

          <!-- User Info & Action -->
          <div class="flex items-center gap-4">
            @if (auth.isAuthenticated()) {
              <div class="hidden sm:flex items-center gap-3">
                <div class="flex flex-col items-end text-right">
                  <span class="text-sm font-medium text-slate-800">{{ auth.userEmail() }}</span>
                  <div class="mt-0.5">
                    @if (auth.isAdmin()) {
                      <span class="badge-admin">ADMIN</span>
                    } @else {
                      <span class="badge-user">USER</span>
                    }
                  </div>
                </div>

                <div class="h-8 w-px bg-slate-200"></div>

                <button
                  type="button"
                  (click)="auth.logout()"
                  class="btn-secondary text-xs px-3 py-1.5 flex items-center gap-1.5"
                  title="Sign Out"
                >
                  <svg class="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                  <span>Logout</span>
                </button>
              </div>

              <!-- Mobile hamburger button -->
              <button
                type="button"
                (click)="toggleMobileMenu()"
                class="md:hidden p-2 rounded-md text-slate-600 hover:text-slate-900 hover:bg-slate-100"
                aria-label="Toggle Navigation"
              >
                <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>
            } @else {
              <div class="flex items-center gap-2">
                <a routerLink="/login" class="btn-primary text-sm">Sign In</a>
              </div>
            }
          </div>
        </div>

        <!-- Mobile Menu Dropdown -->
        @if (auth.isAuthenticated() && mobileMenuOpen()) {
          <div class="md:hidden border-t border-slate-200 py-3 space-y-1">
            <a
              routerLink="/products"
              (click)="mobileMenuOpen.set(false)"
              class="block px-3 py-2 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Products
            </a>
            <a
              routerLink="/categories"
              (click)="mobileMenuOpen.set(false)"
              class="block px-3 py-2 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Categories
            </a>
            <a
              routerLink="/bulk-upload"
              (click)="mobileMenuOpen.set(false)"
              class="block px-3 py-2 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Bulk Upload
            </a>
            <a
              routerLink="/reports"
              (click)="mobileMenuOpen.set(false)"
              class="block px-3 py-2 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-100"
            >
              Reports
            </a>
            @if (auth.isAdmin()) {
              <a
                routerLink="/users"
                (click)="mobileMenuOpen.set(false)"
                class="block px-3 py-2 rounded-md text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Users
              </a>
            }

            <div class="pt-3 border-t border-slate-100 flex items-center justify-between px-3">
              <div>
                <p class="text-sm font-medium text-slate-800">{{ auth.userEmail() }}</p>
                <span [class]="auth.isAdmin() ? 'badge-admin' : 'badge-user'">
                  {{ auth.currentUser()?.role }}
                </span>
              </div>
              <button
                type="button"
                (click)="auth.logout()"
                class="btn-secondary text-xs px-3 py-1.5"
              >
                Logout
              </button>
            </div>
          </div>
        }
      </div>
    </header>
  `
})
export class NavbarComponent {
  protected auth = inject(AuthService);
  mobileMenuOpen = signal<boolean>(false);

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update(v => !v);
  }
}
