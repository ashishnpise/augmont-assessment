import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div class="min-h-[calc(100vh-4rem)] flex items-center justify-center py-12 px-4 sm:px-6 lg:px-8">
      <div class="max-w-md w-full space-y-8 bg-white p-8 rounded-2xl shadow-sm border border-slate-200">
        
        <!-- Header -->
        <div class="text-center">
          <div class="mx-auto w-12 h-12 rounded-xl bg-brand-600 flex items-center justify-center text-white shadow-sm">
            <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
            </svg>
          </div>
          <h2 class="mt-4 text-2xl font-bold text-slate-900 tracking-tight">Sign in to your account</h2>
          <p class="mt-2 text-sm text-slate-600">
            Enterprise Product & Category Management System
          </p>
        </div>

        <!-- Form -->
        <form [formGroup]="loginForm" (ngSubmit)="onSubmit()" class="mt-8 space-y-6">
          <div class="space-y-4">
            
            <!-- Email -->
            <div>
              <label for="email" class="form-label">Email Address</label>
              <input
                id="email"
                type="email"
                formControlName="email"
                autocomplete="email"
                class="form-input"
                [class.border-red-400]="isFieldInvalid('email')"
                placeholder="admin@augmont.com"
              />
              @if (isFieldInvalid('email')) {
                <p class="mt-1 text-xs text-red-600">Valid email is required.</p>
              }
            </div>

            <!-- Password -->
            <div>
              <label for="password" class="form-label">Password</label>
              <input
                id="password"
                type="password"
                formControlName="password"
                autocomplete="current-password"
                class="form-input"
                [class.border-red-400]="isFieldInvalid('password')"
                placeholder="••••••••"
              />
              @if (isFieldInvalid('password')) {
                <p class="mt-1 text-xs text-red-600">Password must be at least 6 characters.</p>
              }
            </div>

          </div>

          <!-- Submit Button -->
          <button
            type="submit"
            [disabled]="loginForm.invalid || isSubmitting()"
            class="btn-primary w-full py-2.5"
          >
            @if (isSubmitting()) {
              <span class="spinner mr-2"></span>
              Signing in...
            } @else {
              Sign In
            }
          </button>

          @if (!isProduction) {
            <!-- Pre-seeded Quick Select (Development Only) -->
            <div class="border-t border-slate-100 pt-4">
              <p class="text-xs text-slate-500 font-medium mb-2 text-center">Quick Fill Demo Accounts:</p>
              <div class="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  (click)="fillAdminDemo()"
                  class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 transition-colors"
                >
                  Admin User
                </button>
                <button
                  type="button"
                  (click)="fillUserDemo()"
                  class="px-2.5 py-1.5 text-xs font-medium rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition-colors"
                >
                  Standard User
                </button>
              </div>
            </div>
          }

        </form>
      </div>
    </div>
  `
})
export class LoginComponent {
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private toastService = inject(ToastService);
  private router = inject(Router);

  protected readonly isProduction = environment.production;
  isSubmitting = signal<boolean>(false);

  loginForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  isFieldInvalid(fieldName: string): boolean {
    const field = this.loginForm.get(fieldName);
    return !!(field && field.invalid && (field.dirty || field.touched));
  }

  fillAdminDemo(): void {
    if (!environment.production) {
      this.fillCredentials('admin@augmont.com', 'Admin@12345');
    }
  }

  fillUserDemo(): void {
    if (!environment.production) {
      this.fillCredentials('user@augmont.com', 'User@12345');
    }
  }

  fillCredentials(email: string, pass: string): void {
    this.loginForm.patchValue({ email, password: pass });
  }

  onSubmit(): void {
    if (this.loginForm.invalid) {
      this.loginForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);

    this.authService.login(this.loginForm.value).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.toastService.showSuccess('Signed in successfully!');
        this.router.navigate(['/products']);
      },
      error: () => {
        this.isSubmitting.set(false);
      }
    });
  }
}
