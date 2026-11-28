import { Injectable, inject, signal, computed } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { User, AuthResponse, LoginPayload } from '../models/user.model';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  // Reactive state signals
  token = signal<string | null>(this.getStoredToken());
  currentUser = signal<User | null>(this.token() ? this.getStoredUser() : null);

  // Computed signals
  isAuthenticated = computed(() => {
    const tok = this.token();
    return !!tok && !this.isTokenExpired(tok);
  });
  isAdmin = computed(() => this.currentUser()?.role === 'ADMIN');
  userEmail = computed(() => this.currentUser()?.email ?? '');

  login(credentials: LoginPayload): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${environment.apiUrl}/auth/login`, credentials).pipe(
      tap((res: any) => {
        const token = res?.accessToken || res?.data?.accessToken || res?.data?.token;
        const user = res?.user || res?.data?.user;
        if (token && user && !this.isTokenExpired(token)) {
          if (typeof window !== 'undefined') {
            localStorage.setItem('token', token);
            localStorage.setItem('user', JSON.stringify(user));
          }
          this.token.set(token);
          this.currentUser.set(user);
        }
      })
    );
  }

  logout(): void {
    this.clearStorage();
    this.token.set(null);
    this.currentUser.set(null);
    this.router.navigate(['/login']);
  }

  ensureValidSession(): boolean {
    const tok = this.token();
    if (!tok || this.isTokenExpired(tok)) {
      if (tok) {
        this.clearStorage();
        this.token.set(null);
        this.currentUser.set(null);
      }
      return false;
    }
    return true;
  }

  isTokenExpired(token: string): boolean {
    try {
      const parts = token.split('.');
      if (parts.length !== 3) {
        return true;
      }
      const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
      const payload = JSON.parse(atob(padded)) as { exp?: number };
      if (typeof payload.exp !== 'number') {
        return true;
      }
      return payload.exp * 1000 <= Date.now();
    } catch {
      return true;
    }
  }

  private clearStorage(): void {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
    }
  }

  private getStoredToken(): string | null {
    if (typeof window !== 'undefined') {
      const stored = localStorage.getItem('token');
      if (!stored) {
        return null;
      }
      if (this.isTokenExpired(stored)) {
        this.clearStorage();
        return null;
      }
      return stored;
    }
    return null;
  }

  private getStoredUser(): User | null {
    if (typeof window !== 'undefined') {
      const raw = localStorage.getItem('user');
      if (raw) {
        try {
          return JSON.parse(raw);
        } catch {
          return null;
        }
      }
    }
    return null;
  }
}
