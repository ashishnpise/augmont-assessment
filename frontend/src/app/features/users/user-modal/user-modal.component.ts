import { Component, inject, input, output, effect, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { UserService } from '../../../core/services/user.service';
import { ToastService } from '../../../core/services/toast.service';
import { User, UserRole, UpdateUserPayload } from '../../../core/models/user.model';

@Component({
  selector: 'app-user-modal',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    @if (isOpen()) {
      <div class="modal-backdrop" (click)="onBackdropClick($event)">
        <div class="modal-content p-6">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 class="text-lg font-bold text-slate-900">
                {{ isEditMode() ? 'Edit User Account' : 'Add User / Admin' }}
              </h3>
              <p class="text-xs text-slate-500 mt-0.5">
                {{
                  isEditMode()
                    ? 'Update account email, role, or reset password.'
                    : 'Provision a new Standard User or Administrator account.'
                }}
              </p>
            </div>
            <button
              type="button"
              (click)="onClose()"
              class="btn-icon"
              aria-label="Close modal"
            >
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <form [formGroup]="userForm" (ngSubmit)="onSubmit()" class="mt-4 space-y-4">
            <!-- Email -->
            <div>
              <label for="userEmail" class="form-label">Email Address *</label>
              <input
                id="userEmail"
                type="email"
                formControlName="email"
                class="form-input"
                [class.border-red-400]="isFieldInvalid('email')"
                placeholder="member@augmont.com"
              />
              @if (isFieldInvalid('email')) {
                <p class="mt-1 text-xs text-red-600">A valid email address is required.</p>
              }
            </div>

            <!-- Role -->
            <div>
              <label for="userRole" class="form-label">Account Role *</label>
              <select
                id="userRole"
                formControlName="role"
                class="form-input"
              >
                <option value="USER">Standard User (Create &amp; Update catalog only)</option>
                <option value="ADMIN">Administrator (Full CRUD, Delete, User Management &amp; Audit Logs)</option>
              </select>
              @if (isSelfAccount()) {
                <p class="mt-1 text-xs text-amber-700">
                  Role cannot be downgraded on your currently signed-in administrator account.
                </p>
              }
            </div>

            <!-- Password -->
            <div>
              <label for="userPassword" class="form-label">
                {{ isEditMode() ? 'New Password (Optional)' : 'Password *' }}
              </label>
              <input
                id="userPassword"
                type="password"
                formControlName="password"
                autocomplete="new-password"
                class="form-input"
                [class.border-red-400]="isFieldInvalid('password')"
                [placeholder]="isEditMode() ? 'Leave blank to keep existing password' : 'At least 6 characters'"
              />
              @if (isFieldInvalid('password')) {
                <p class="mt-1 text-xs text-red-600">Password must be at least 6 characters.</p>
              }
            </div>

            <!-- Actions -->
            <div class="mt-6 flex justify-end gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                class="btn-secondary"
                (click)="onClose()"
                [disabled]="isSubmitting()"
              >
                Cancel
              </button>
              <button
                type="submit"
                class="btn-primary"
                [disabled]="userForm.invalid || isSubmitting()"
              >
                @if (isSubmitting()) {
                  <span class="spinner mr-2"></span>
                  Saving...
                } @else {
                  {{ isEditMode() ? 'Update Account' : 'Create Account' }}
                }
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `
})
export class UserModalComponent {
  private fb = inject(FormBuilder);
  private userService = inject(UserService);
  private toast = inject(ToastService);

  isOpen = input<boolean>(false);
  user = input<User | null>(null);
  currentUserId = input<string | null>(null);

  saved = output<void>();
  closed = output<void>();

  isSubmitting = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  isSelfAccount = signal<boolean>(false);

  userForm: FormGroup = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    role: ['USER' as UserRole, [Validators.required]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  constructor() {
    effect(() => {
      const target = this.user();
      const selfId = this.currentUserId();
      const passwordCtrl = this.userForm.get('password');
      const roleCtrl = this.userForm.get('role');

      if (target) {
        this.isEditMode.set(true);
        const editingSelf = !!selfId && target.id === selfId;
        this.isSelfAccount.set(editingSelf);

        passwordCtrl?.setValidators([Validators.minLength(6)]);
        passwordCtrl?.updateValueAndValidity({ emitEvent: false });

        if (editingSelf) {
          roleCtrl?.disable({ emitEvent: false });
        } else {
          roleCtrl?.enable({ emitEvent: false });
        }

        this.userForm.reset(
          {
            email: target.email,
            role: target.role,
            password: '',
          },
          { emitEvent: false }
        );
      } else {
        this.isEditMode.set(false);
        this.isSelfAccount.set(false);

        passwordCtrl?.setValidators([Validators.required, Validators.minLength(6)]);
        passwordCtrl?.updateValueAndValidity({ emitEvent: false });
        roleCtrl?.enable({ emitEvent: false });

        this.userForm.reset(
          {
            email: '',
            role: 'USER',
            password: '',
          },
          { emitEvent: false }
        );
      }
    });
  }

  isFieldInvalid(name: string): boolean {
    const control = this.userForm.get(name);
    if (!control) return false;
    if (name === 'password' && this.isEditMode() && !control.value) {
      return false;
    }
    return control.invalid && (control.dirty || control.touched);
  }

  onSubmit(): void {
    if (this.userForm.invalid) {
      this.userForm.markAllAsTouched();
      return;
    }

    const rawVal = this.userForm.getRawValue();
    const email = String(rawVal.email || '').trim().toLowerCase();
    const role = (rawVal.role || 'USER') as UserRole;
    const password = String(rawVal.password || '');

    this.isSubmitting.set(true);

    const target = this.user();
    if (this.isEditMode() && target) {
      const payload: UpdateUserPayload = { email };
      if (!this.isSelfAccount()) {
        payload.role = role;
      }
      if (password.trim().length > 0) {
        payload.password = password;
      }

      this.userService.updateUser(target.id, payload).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.showSuccess('User account updated successfully');
          this.saved.emit();
        },
        error: () => this.isSubmitting.set(false)
      });
    } else {
      this.userService.createUser({ email, password, role }).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.showSuccess(`${role === 'ADMIN' ? 'Admin' : 'User'} account created successfully`);
          this.saved.emit();
        },
        error: () => this.isSubmitting.set(false)
      });
    }
  }

  onClose(): void {
    this.closed.emit();
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget && !this.isSubmitting()) {
      this.onClose();
    }
  }
}

