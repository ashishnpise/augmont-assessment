import { Injectable, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  type: ToastType;
  message: string;
}

@Injectable({ providedIn: 'root' })
export class ToastService {
  toasts = signal<ToastMessage[]>([]);

  showSuccess(message: string, duration = 4000): void {
    this.addToast('success', message, duration);
  }

  showError(message: string, duration = 5000): void {
    this.addToast('error', message, duration);
  }

  showInfo(message: string, duration = 4000): void {
    this.addToast('info', message, duration);
  }

  showWarning(message: string, duration = 4000): void {
    this.addToast('warning', message, duration);
  }

  remove(id: string): void {
    this.toasts.update(items => items.filter(t => t.id !== id));
  }

  private addToast(type: ToastType, message: string, duration: number): void {
    const id = `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
    const newToast: ToastMessage = { id, type, message };

    this.toasts.update(items => [...items, newToast]);

    if (duration > 0) {
      setTimeout(() => {
        this.remove(id);
      }, duration);
    }
  }
}
