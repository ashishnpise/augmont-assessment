import { Component, inject, input, output, effect, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { CategoryService } from '../../../core/services/category.service';
import { ToastService } from '../../../core/services/toast.service';
import { Category } from '../../../core/models/category.model';

@Component({
  selector: 'app-category-modal',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    @if (isOpen()) {
      <div class="modal-backdrop" (click)="onBackdropClick($event)">
        <div class="modal-content p-6">
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-bold text-slate-900">
              {{ isEditMode() ? 'Edit Category' : 'Create New Category' }}
            </h3>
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

          <form [formGroup]="categoryForm" (ngSubmit)="onSubmit()" class="mt-4 space-y-4">
            <div>
              <label for="name" class="form-label">Category Name *</label>
              <input
                id="name"
                type="text"
                formControlName="name"
                class="form-input"
                [class.border-red-400]="isFieldInvalid('name')"
                placeholder="e.g. Gold Bullion"
              />
              @if (isFieldInvalid('name')) {
                <p class="mt-1 text-xs text-red-600">Category name is required.</p>
              }
            </div>

            <div class="mt-6 flex justify-end gap-3 pt-3 border-t border-slate-100">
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
                [disabled]="categoryForm.invalid || isSubmitting()"
              >
                @if (isSubmitting()) {
                  <span class="spinner mr-2"></span>
                  Saving...
                } @else {
                  {{ isEditMode() ? 'Update Category' : 'Save Category' }}
                }
              </button>
            </div>
          </form>
        </div>
      </div>
    }
  `
})
export class CategoryModalComponent {
  private fb = inject(FormBuilder);
  private categoryService = inject(CategoryService);
  private toast = inject(ToastService);

  isOpen = input<boolean>(false);
  category = input<Category | null>(null);

  saved = output<void>();
  closed = output<void>();

  isSubmitting = signal<boolean>(false);
  isEditMode = signal<boolean>(false);

  categoryForm: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
  });

  constructor() {
    effect(() => {
      const cat = this.category();
      if (cat) {
        this.isEditMode.set(true);
        this.categoryForm.patchValue({
          name: cat.name,
        });
      } else {
        this.isEditMode.set(false);
        this.categoryForm.reset({
          name: '',
        });
      }
    });
  }

  isFieldInvalid(name: string): boolean {
    const control = this.categoryForm.get(name);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  onSubmit(): void {
    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    const formVal = this.categoryForm.value;

    const currentCat = this.category();
    if (this.isEditMode() && currentCat) {
      this.categoryService.updateCategory(currentCat.id, formVal).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.showSuccess('Category updated successfully');
          this.saved.emit();
        },
        error: () => this.isSubmitting.set(false)
      });
    } else {
      this.categoryService.createCategory(formVal).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.showSuccess('Category created successfully');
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
