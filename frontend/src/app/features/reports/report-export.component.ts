import { Component, inject, signal } from '@angular/core';
import { ReportService } from '../../core/services/report.service';
import { ToastService } from '../../core/services/toast.service';

@Component({
  selector: 'app-report-export',
  standalone: true,
  template: `
    <div class="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      <!-- Page Header -->
      <div class="pb-6 border-b border-slate-200">
        <h1 class="text-2xl font-bold text-slate-900 tracking-tight">Catalog Reports & Export</h1>
        <p class="text-sm text-slate-500 mt-1">
          Export full catalog data with HTTP chunked streaming directly from PostgreSQL cursor.
        </p>
      </div>

      <!-- Export Cards Grid -->
      <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
        
        <!-- CSV Export Card -->
        <div class="card p-6 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div>
            <div class="w-12 h-12 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-4">
              <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 class="text-lg font-bold text-slate-900">CSV Export</h3>
            <p class="text-sm text-slate-500 mt-2">
              High-speed, lightweight comma-separated values file suitable for data analysis, spreadsheets, and batch pipelines.
            </p>
            <div class="mt-4 text-xs text-slate-400 space-y-1">
              <div>• Format: Standard RFC 4180 CSV</div>
              <div>• Transfer: HTTP Chunked Stream</div>
            </div>
          </div>

          <div class="mt-6 pt-4 border-t border-slate-100">
            <button
              type="button"
              (click)="exportData('csv')"
              [disabled]="isExportingCsv() || isExportingXlsx()"
              class="btn-primary w-full py-2.5 bg-emerald-600 hover:bg-emerald-700"
            >
              @if (isExportingCsv()) {
                <span class="spinner mr-2"></span>
                Streaming CSV...
              } @else {
                <svg class="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download CSV
              }
            </button>
          </div>
        </div>

        <!-- XLSX Export Card -->
        <div class="card p-6 flex flex-col justify-between hover:shadow-md transition-shadow">
          <div>
            <div class="w-12 h-12 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center mb-4">
              <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
              </svg>
            </div>
            <h3 class="text-lg font-bold text-slate-900">Excel (XLSX) Export</h3>
            <p class="text-sm text-slate-500 mt-2">
              Structured Microsoft Excel workbook with styled columns, auto-width headers, and numeric formatting.
            </p>
            <div class="mt-4 text-xs text-slate-400 space-y-1">
              <div>• Format: OpenXML Spreadsheet (.xlsx)</div>
              <div>• Transfer: Binary Stream</div>
            </div>
          </div>

          <div class="mt-6 pt-4 border-t border-slate-100">
            <button
              type="button"
              (click)="exportData('xlsx')"
              [disabled]="isExportingCsv() || isExportingXlsx()"
              class="btn-primary w-full py-2.5 bg-blue-600 hover:bg-blue-700"
            >
              @if (isExportingXlsx()) {
                <span class="spinner mr-2"></span>
                Generating Excel...
              } @else {
                <svg class="w-4 h-4 mr-2" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                </svg>
                Download Excel (XLSX)
              }
            </button>
          </div>
        </div>

      </div>

      <!-- Architectural Feature Callout -->
      <div class="card p-6 bg-slate-50 border border-slate-200">
        <h4 class="font-bold text-slate-900 text-sm">Streaming Architecture Notes:</h4>
        <p class="mt-2 text-xs text-slate-600 leading-relaxed">
          Report exports use backend cursor streaming (<code class="font-mono bg-white px-1.5 py-0.5 rounded border border-slate-200">pg-query-stream</code>). 
          Records are written directly to the HTTP response pipe in chunks without accumulating the entire dataset into memory. 
          This guarantees stable performance and constant low RAM consumption even for massive catalogs with hundreds of thousands of items.
        </p>
      </div>

    </div>
  `
})
export class ReportExportComponent {
  private reportService = inject(ReportService);
  private toast = inject(ToastService);

  isExportingCsv = signal<boolean>(false);
  isExportingXlsx = signal<boolean>(false);

  exportData(format: 'csv' | 'xlsx'): void {
    if (format === 'csv') {
      this.isExportingCsv.set(true);
    } else {
      this.isExportingXlsx.set(true);
    }

    this.reportService.downloadReport(format).subscribe({
      next: () => {
        if (format === 'csv') {
          this.isExportingCsv.set(false);
        } else {
          this.isExportingXlsx.set(false);
        }
        this.toast.showSuccess(`Catalog report (${format.toUpperCase()}) downloaded successfully.`);
      },
      error: () => {
        if (format === 'csv') {
          this.isExportingCsv.set(false);
        } else {
          this.isExportingXlsx.set(false);
        }
      }
    });
  }
}
