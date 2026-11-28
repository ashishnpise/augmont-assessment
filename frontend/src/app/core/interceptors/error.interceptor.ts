import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, from, switchMap, throwError } from 'rxjs';
import { ToastService } from '../services/toast.service';
import { AuthService } from '../services/auth.service';

function extractErrorMessage(raw: unknown, fallback: string): string {
  if (raw && typeof raw === 'object' && 'message' in raw && typeof (raw as any).message === 'string') {
    return (raw as any).message;
  }
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (parsed?.message) {
        return parsed.message;
      }
    } catch {
      return raw;
    }
  }
  return fallback;
}

export const errorInterceptorFn: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const auth = inject(AuthService);

  const showToastForStatus = (error: HttpErrorResponse, errorMessage: string) => {
    if (error.status === 401) {
      if (auth.isAuthenticated()) {
        toast.showError('Session expired. Please log in.');
        auth.logout();
      } else {
        toast.showError(errorMessage || 'Invalid credentials.');
      }
    } else if (error.status === 403) {
      toast.showError(
        errorMessage || 'Access Denied: You do not have permission for this action.'
      );
    } else if (error.status === 404) {
      toast.showError(errorMessage || 'Resource not found.');
    } else if (
      error.status === 400 ||
      error.status === 409 ||
      error.status === 422 ||
      error.status === 429
    ) {
      toast.showError(errorMessage || 'Validation error.');
    } else if (error.status >= 500) {
      toast.showError(`Server error (${error.status}): ${errorMessage}`);
    } else if (error.status === 0) {
      toast.showError('Unable to reach server. Please check your connection.');
    }
  };

  return next(req).pipe(
    catchError((error: HttpErrorResponse) => {
      const fallback = error.message || 'An unexpected error occurred.';

      if (typeof Blob !== 'undefined' && error.error instanceof Blob) {
        return from(error.error.text()).pipe(
          switchMap((blobText) => {
            const errorMessage = extractErrorMessage(blobText, fallback);
            showToastForStatus(error, errorMessage);
            return throwError(() => error);
          })
        );
      }

      const errorMessage = extractErrorMessage(error.error, fallback);
      showToastForStatus(error, errorMessage);
      return throwError(() => error);
    })
  );
};
