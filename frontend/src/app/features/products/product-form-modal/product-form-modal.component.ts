import { Component, ElementRef, inject, input, output, effect, signal, viewChild } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProductService } from '../../../core/services/product.service';
import { ToastService } from '../../../core/services/toast.service';
import { Product } from '../../../core/models/product.model';
import { Category } from '../../../core/models/category.model';

@Component({
  selector: 'app-product-form-modal',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    @if (isOpen()) {
      <div class="modal-backdrop" (click)="onBackdropClick($event)">
        <div class="modal-content max-w-xl p-6">
          
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <h3 class="text-lg font-bold text-slate-900">
              {{ isEditMode() ? 'Edit Product' : 'Add New Product' }}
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

          <!-- Form -->
          <form [formGroup]="productForm" (ngSubmit)="onSubmit()" class="mt-4 space-y-4">
            
            <!-- Product Name -->
            <div>
              <label for="name" class="form-label">Product Name *</label>
              <input
                id="name"
                type="text"
                formControlName="name"
                class="form-input"
                [class.border-red-400]="isFieldInvalid('name')"
                placeholder="e.g. 24K Gold Coin 10g"
              />
              @if (isFieldInvalid('name')) {
                <p class="mt-1 text-xs text-red-600">Product name is required (min 2 characters).</p>
              }
            </div>

            <!-- Price & Category Row -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              
              <!-- Price -->
              <div>
                <label for="price" class="form-label">Price (₹) *</label>
                <input
                  id="price"
                  type="number"
                  step="0.01"
                  min="0"
                  formControlName="price"
                  class="form-input"
                  [class.border-red-400]="isFieldInvalid('price')"
                  placeholder="e.g. 74500.00"
                />
                @if (isFieldInvalid('price')) {
                  <p class="mt-1 text-xs text-red-600">Valid positive price is required.</p>
                }
              </div>

              <!-- Category -->
              <div>
                <label for="categoryId" class="form-label">Category *</label>
                <select
                  id="categoryId"
                  formControlName="categoryId"
                  class="form-input"
                  [class.border-red-400]="isFieldInvalid('categoryId')"
                >
                  <option value="" disabled>Select category...</option>
                  @for (cat of categories(); track cat.id) {
                    <option [value]="cat.id">{{ cat.name }}</option>
                  }
                </select>
                @if (isFieldInvalid('categoryId')) {
                  <p class="mt-1 text-xs text-red-600">Please select a category.</p>
                }
              </div>

            </div>

            <!-- Product Image -->
            <div>
              <label class="form-label">Product Image (JPEG, PNG, WebP, GIF)</label>
              
              <div class="mt-1 flex items-center gap-4">
                @if (imagePreview()) {
                  <div class="relative w-16 h-16 rounded-lg overflow-hidden border border-slate-200 shrink-0">
                    <img [src]="imagePreview()" alt="Preview" class="w-full h-full object-cover" />
                    <button
                      type="button"
                      (click)="removeSelectedImage()"
                      class="absolute top-0 right-0 p-0.5 bg-black/60 text-white hover:bg-black/80"
                      title="Remove image"
                    >
                      <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                        <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                      </svg>
                    </button>
                  </div>
                }

                <div class="flex-1">
                  <input
                    type="file"
                    #fileInput
                    (change)="onFileSelected($event)"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    class="block w-full text-xs text-slate-500 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-slate-100 file:text-slate-700 hover:file:bg-slate-200 cursor-pointer"
                  />
                  <p class="mt-1 text-xs text-slate-400">Max file size: 10MB.</p>
                </div>
              </div>
            </div>

            <!-- Action Buttons -->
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
                [disabled]="productForm.invalid || isSubmitting()"
              >
                @if (isSubmitting()) {
                  <span class="spinner mr-2"></span>
                  Saving...
                } @else {
                  {{ isEditMode() ? 'Update Product' : 'Create Product' }}
                }
              </button>
            </div>

          </form>

        </div>
      </div>
    }
  `
})
export class ProductFormModalComponent {
  private fb = inject(FormBuilder);
  private productService = inject(ProductService);
  private toast = inject(ToastService);

  isOpen = input<boolean>(false);
  product = input<Product | null>(null);
  categories = input<Category[]>([]);

  saved = output<void>();
  closed = output<void>();

  fileInput = viewChild<ElementRef<HTMLInputElement>>('fileInput');

  isSubmitting = signal<boolean>(false);
  isEditMode = signal<boolean>(false);
  selectedFile: File | null = null;
  imagePreview = signal<string | null>(null);
  imageRemoved = signal<boolean>(false);

  productForm: FormGroup = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    price: [null, [Validators.required, Validators.min(0)]],
    categoryId: ['', [Validators.required]]
  });

  constructor() {
    effect(() => {
      const p = this.product();
      if (p) {
        this.isEditMode.set(true);
        this.productForm.patchValue({
          name: p.name,
          price: p.price,
          categoryId: p.categoryId
        });
        this.imagePreview.set(p.imageUrl || null);
        this.selectedFile = null;
        this.imageRemoved.set(false);
      } else {
        this.isEditMode.set(false);
        this.productForm.reset({
          name: '',
          price: null,
          categoryId: ''
        });
        this.imagePreview.set(null);
        this.selectedFile = null;
        this.imageRemoved.set(false);
      }
      const inputEl = this.fileInput()?.nativeElement;
      if (inputEl) {
        inputEl.value = '';
      }
    });
  }

  isFieldInvalid(name: string): boolean {
    const control = this.productForm.get(name);
    return !!(control && control.invalid && (control.dirty || control.touched));
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      if (file.size > 10 * 1024 * 1024) {
        this.toast.showError('Image file size exceeds 10MB limit.');
        input.value = '';
        return;
      }
      this.selectedFile = file;
      this.imageRemoved.set(false);

      // Create preview
      const reader = new FileReader();
      reader.onload = () => {
        this.imagePreview.set(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  }

  removeSelectedImage(): void {
    this.selectedFile = null;
    this.imagePreview.set(null);
    this.imageRemoved.set(true);
    const inputEl = this.fileInput()?.nativeElement;
    if (inputEl) {
      inputEl.value = '';
    }
  }

  onSubmit(): void {
    if (this.productForm.invalid) {
      this.productForm.markAllAsTouched();
      return;
    }

    this.isSubmitting.set(true);
    const formVal = this.productForm.value;

    const formData = new FormData();
    formData.append('name', formVal.name);
    formData.append('price', String(formVal.price));
    formData.append('categoryId', formVal.categoryId);

    if (this.selectedFile) {
      formData.append('image', this.selectedFile);
    } else if (this.isEditMode() && this.imageRemoved()) {
      formData.append('removeImage', 'true');
    }

    const currentProd = this.product();
    if (this.isEditMode() && currentProd) {
      this.productService.updateProduct(currentProd.id, formData).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.showSuccess('Product updated successfully');
          this.saved.emit();
        },
        error: () => this.isSubmitting.set(false)
      });
    } else {
      this.productService.createProduct(formData).subscribe({
        next: () => {
          this.isSubmitting.set(false);
          this.toast.showSuccess('Product created successfully');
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
