import { Component, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Product } from '../../../core/models/product.model';
import { IndianNumberPipe } from '../../../shared/pipes/indian-number.pipe';

@Component({
  selector: 'app-product-detail-modal',
  standalone: true,
  imports: [DatePipe, IndianNumberPipe],
  template: `
    @if (isOpen() && product()) {
      <div class="modal-backdrop" (click)="onBackdropClick($event)">
        <div class="modal-content max-w-2xl p-6">
          
          <!-- Header -->
          <div class="flex items-center justify-between pb-4 border-b border-slate-100">
            <div>
              <h3 class="text-xl font-bold text-slate-900">{{ product()?.name }}</h3>
              <p class="text-xs text-slate-500 mt-0.5">Sequential UUIDv7: <code class="font-mono bg-slate-100 px-1 py-0.5 rounded">{{ product()?.id }}</code></p>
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

          <!-- Body -->
          <div class="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
            
            <!-- Image Section -->
            <div class="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-xl border border-slate-200">
              @if (product()?.imageUrl) {
                <img
                  [src]="product()?.imageUrl"
                  alt="{{ product()?.name }}"
                  class="max-h-56 max-w-full object-contain rounded-lg shadow-xs"
                />
              } @else {
                <div class="w-32 h-32 rounded-xl bg-slate-200 flex flex-col items-center justify-center text-slate-400">
                  <svg class="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  <span class="text-xs mt-2 font-medium">No Image Uploaded</span>
                </div>
              }
            </div>

            <!-- Details Section -->
            <div class="space-y-4">
              <div>
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Price</span>
                <p class="text-2xl font-bold text-slate-900 mt-0.5">₹{{ product()?.price | indianNumber }}</p>
              </div>

              <div>
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Category</span>
                <div class="mt-1">
                  <span class="badge-category text-sm px-2.5 py-1">
                    {{ product()?.category?.name || 'Unassigned' }}
                  </span>
                </div>
              </div>

              <!-- Audit Trail Section -->
              <div class="pt-3 border-t border-slate-100 space-y-2">
                <span class="text-xs font-semibold uppercase tracking-wider text-slate-400">Audit Information</span>
                
                <div class="text-xs text-slate-600 bg-slate-50 p-3 rounded-lg border border-slate-100 space-y-1.5">
                  <div class="flex justify-between">
                    <span class="font-medium text-slate-500">Created:</span>
                    <span>{{ product()?.createdAt | date:'medium' }}</span>
                  </div>
                  @if (product()?.creator) {
                    <div class="flex justify-between">
                      <span class="font-medium text-slate-500">Created By:</span>
                      <span class="font-mono text-slate-700">{{ product()?.creator?.email }}</span>
                    </div>
                  }
                  <div class="flex justify-between pt-1 border-t border-slate-200">
                    <span class="font-medium text-slate-500">Last Modified:</span>
                    <span>{{ product()?.updatedAt | date:'medium' }}</span>
                  </div>
                  @if (product()?.updater) {
                    <div class="flex justify-between">
                      <span class="font-medium text-slate-500">Modified By:</span>
                      <span class="font-mono text-slate-700">{{ product()?.updater?.email }}</span>
                    </div>
                  }
                </div>
              </div>

            </div>

          </div>

          <!-- Footer -->
          <div class="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div class="flex items-center gap-2">
              <button
                type="button"
                class="btn-primary"
                (click)="onEdit()"
              >
                <svg class="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z" />
                </svg>
                Edit
              </button>

              @if (canDelete()) {
                <button
                  type="button"
                  class="btn-danger px-4 py-2 text-sm rounded-lg"
                  (click)="onDelete()"
                >
                  <svg class="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                  </svg>
                  Delete
                </button>
              }
            </div>

            <button
              type="button"
              class="btn-secondary"
              (click)="onClose()"
            >
              Close
            </button>
          </div>

        </div>
      </div>
    }
  `
})
export class ProductDetailModalComponent {
  isOpen = input<boolean>(false);
  product = input<Product | null>(null);
  canDelete = input<boolean>(false);

  closed = output<void>();
  edit = output<Product>();
  delete = output<Product>();

  onClose(): void {
    this.closed.emit();
  }

  onEdit(): void {
    const current = this.product();
    if (current) {
      this.edit.emit(current);
    }
  }

  onDelete(): void {
    const current = this.product();
    if (current) {
      this.delete.emit(current);
    }
  }

  onBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.onClose();
    }
  }
}
