import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { NavbarComponent } from './shared/components/navbar/navbar.component';
import { ToastComponent } from './shared/components/toast/toast.component';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [RouterOutlet, NavbarComponent, ToastComponent],
  template: `
    <div class="min-h-screen flex flex-col bg-slate-50 text-slate-900 font-sans">
      <!-- Navbar Component -->
      <app-navbar />

      <!-- Main Router Outlet -->
      <main class="flex-1">
        <router-outlet />
      </main>

      <!-- Global Toast Container -->
      <app-toast />

      <!-- Minimal Enterprise Footer -->
      <footer class="bg-white border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <p>© 2026 Enterprise Product & Category Management System. Built with Angular 21 (Zoneless).</p>
        </div>
      </footer>
    </div>
  `
})
export class AppComponent {}
