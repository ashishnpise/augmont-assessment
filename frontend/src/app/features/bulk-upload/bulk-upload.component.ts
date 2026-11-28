import { Component, inject, signal, computed, OnDestroy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { BulkUploadService } from '../../core/services/bulk-upload.service';
import { ToastService } from '../../core/services/toast.service';
import {
  BulkJobQueryParams,
  BulkJobStatus,
  BulkUploadJobRecord,
  JobProgressEvent,
} from '../../core/models/bulk-job.model';
import { buildPaginationTokens, parsePositiveInt } from '../../shared/utils/pagination.util';

const VALID_BULK_STATUSES: ReadonlyArray<BulkJobStatus> = [
  'PENDING',
  'PROCESSING',
  'COMPLETED',
  'FAILED',
  'INTERRUPTED',
];

@Component({
  selector: 'app-bulk-upload',
  standalone: true,
  imports: [DatePipe, FormsModule],
  template: `
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8">
      
      <!-- Page Header -->
      <div class="pb-6 border-b border-slate-200">
        <h1 class="text-2xl font-bold text-slate-900 tracking-tight">Bulk Product Upload</h1>
        <p class="text-sm text-slate-500 mt-1">
          Asynchronously import large volume product datasets (CSV, XLSX) with real-time SSE progress streaming and upload history.
        </p>
      </div>

      <!-- Drag & Drop Zone -->
      <div
        class="card border-2 border-dashed transition-all duration-200"
        [class.cursor-pointer]="!isUploading()"
        [class.cursor-wait]="isUploading()"
        [class.opacity-75]="isUploading()"
        [class.border-brand-500]="isDragging()"
        [class.bg-brand-50/50]="isDragging()"
        [class.border-slate-300]="!isDragging()"
        [class.bg-white]="!isDragging()"
        (dragover)="onDragOver($event)"
        (dragleave)="onDragLeave($event)"
        (drop)="onDrop($event)"
        (click)="!isUploading() && fileInput.click()"
      >
        <input
          #fileInput
          type="file"
          (change)="onFileSelected($event)"
          accept=".csv, .xlsx"
          hidden
        />

        <div class="p-10 flex flex-col items-center justify-center text-center">
          <div class="w-16 h-16 rounded-2xl bg-brand-50 flex items-center justify-center text-brand-600 mb-4 shadow-xs">
            @if (isUploading()) {
              <span class="spinner"></span>
            } @else {
              <svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
            }
          </div>

          @if (isUploading()) {
            <h3 class="text-lg font-semibold text-slate-900">
              Uploading {{ uploadingFileName() }}...
            </h3>
            <p class="text-sm text-slate-500 mt-1">
              Sending file ({{ uploadingFileSize() }}) to the server. Real-time processing progress will start momentarily.
            </p>
            <div class="w-full max-w-md mt-4 bg-slate-100 rounded-full h-2.5 overflow-hidden">
              <div class="bg-brand-600 h-2.5 rounded-full w-2/3 animate-pulse"></div>
            </div>
          } @else {
            <h3 class="text-lg font-semibold text-slate-900">
              Drag & drop catalog file here, or <span class="text-brand-600 underline">browse</span>
            </h3>
            <p class="text-sm text-slate-500 mt-1">
              Supports CSV and XLSX formats up to 500,000 products
            </p>

            <div class="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400 font-medium">
              <span>✓ Auto-category mapping</span>
              <span>•</span>
              <span>✓ Sequential UUIDv7 generation</span>
              <span>•</span>
              <span>✓ Resume interrupted jobs</span>
            </div>
          }
        </div>
      </div>

      <!-- Active Job Progress & Post-Upload Outcome Card -->
      @if (activeJob(); as job) {
        <div class="card p-6 bg-white border border-slate-200 shadow-md">
          
          <!-- Job Header -->
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <div class="flex flex-wrap items-center gap-2">
                <h4 class="font-bold text-slate-900 text-base">
                  {{ job.fileName || 'Bulk Processing Job' }}
                </h4>
                <span
                  class="text-xs px-2.5 py-0.5 rounded-full font-semibold"
                  [class.badge-pending]="job.status === 'PENDING'"
                  [class.badge-processing]="job.status === 'PROCESSING'"
                  [class.badge-completed]="job.status === 'COMPLETED'"
                  [class.badge-failed]="job.status === 'FAILED'"
                  [class.badge-interrupted]="job.status === 'INTERRUPTED'"
                >
                  {{ job.status }}
                </span>
                @if (job.duplicate) {
                  <span class="badge-category">Already Uploaded</span>
                }
              </div>
              <p class="text-xs text-slate-500 font-mono mt-1">Job ID: {{ job.jobId }}</p>
            </div>

            <div class="flex items-center gap-2">
              @if (job.status === 'INTERRUPTED' || job.status === 'FAILED') {
                <button
                  type="button"
                  (click)="resumeJob(job.jobId)"
                  [disabled]="isResuming()"
                  class="btn-primary text-xs"
                >
                  @if (isResuming()) {
                    <span class="spinner mr-1.5"></span>
                    Resuming...
                  } @else {
                    <svg class="w-4 h-4 mr-1.5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    Resume Processing
                  }
                </button>
              }

              <button
                type="button"
                (click)="dismissActiveJob()"
                class="btn-secondary text-xs px-3 py-1.5"
              >
                Dismiss
              </button>
            </div>
          </div>

          <!-- Post-Upload Outcome Banner -->
          <div
            class="mt-4 p-3.5 rounded-lg border text-sm flex items-start gap-3"
            [class.bg-blue-50]="job.status === 'PENDING' || job.status === 'PROCESSING'"
            [class.border-blue-200]="job.status === 'PENDING' || job.status === 'PROCESSING'"
            [class.text-blue-800]="job.status === 'PENDING' || job.status === 'PROCESSING'"
            [class.bg-emerald-50]="job.status === 'COMPLETED' && job.failedRows === 0"
            [class.border-emerald-200]="job.status === 'COMPLETED' && job.failedRows === 0"
            [class.text-emerald-800]="job.status === 'COMPLETED' && job.failedRows === 0"
            [class.bg-amber-50]="job.status === 'COMPLETED' && job.failedRows > 0"
            [class.border-amber-200]="job.status === 'COMPLETED' && job.failedRows > 0"
            [class.text-amber-900]="job.status === 'COMPLETED' && job.failedRows > 0"
            [class.bg-red-50]="job.status === 'FAILED'"
            [class.border-red-200]="job.status === 'FAILED'"
            [class.text-red-800]="job.status === 'FAILED'"
            [class.bg-orange-50]="job.status === 'INTERRUPTED'"
            [class.border-orange-200]="job.status === 'INTERRUPTED'"
            [class.text-orange-800]="job.status === 'INTERRUPTED'"
          >
            <div class="font-medium">{{ getOutcomeDescription(job) }}</div>
          </div>

          <!-- Progress Bar -->
          <div class="mt-5 space-y-2">
            <div class="flex justify-between items-center text-sm">
              <span class="font-medium text-slate-700">Real-Time Ingestion Progress</span>
              <span class="font-bold text-brand-600 text-base">{{ job.percentage }}%</span>
            </div>

            <div class="w-full bg-slate-100 rounded-full h-3 overflow-hidden shadow-inner">
              <div
                class="bg-brand-600 h-3 rounded-full transition-all duration-300 ease-out"
                [style.width.%]="job.percentage"
                [class.bg-emerald-500]="job.status === 'COMPLETED'"
                [class.bg-red-500]="job.status === 'FAILED'"
                [class.bg-orange-500]="job.status === 'INTERRUPTED'"
              ></div>
            </div>
          </div>

          <!-- Counters Grid -->
          <div class="mt-6 grid grid-cols-1 sm:grid-cols-3 gap-4 text-center">
            <div class="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span class="text-xs text-slate-500 font-medium">Imported Rows</span>
              <p class="text-lg font-bold text-emerald-700 mt-0.5">{{ job.processedRows }}</p>
            </div>

            <div class="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span class="text-xs text-slate-500 font-medium">Failed / Skipped Rows</span>
              <p
                class="text-lg font-bold mt-0.5"
                [class.text-red-600]="job.failedRows > 0"
                [class.text-slate-900]="job.failedRows === 0"
              >
                {{ job.failedRows }}
              </p>
            </div>

            <div class="p-3 bg-slate-50 rounded-lg border border-slate-100">
              <span class="text-xs text-slate-500 font-medium">Total Rows in File</span>
              <p class="text-lg font-bold text-slate-900 mt-0.5">{{ job.totalRows }}</p>
            </div>
          </div>

          <!-- Validation Errors Preview & Download -->
          @if (job.failedRows > 0 || (job.errorLog && job.errorLog.length > 0)) {
            <div class="mt-5 pt-4 border-t border-slate-100">
              <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                <h5 class="text-xs font-semibold uppercase tracking-wider text-red-700">
                  Row Error Details (showing {{ job.errorLog?.length || 0 }} of {{ job.failedRows || job.errorLog?.length || 0 }})
                </h5>
                <div class="flex items-center gap-2">
                  <button
                    type="button"
                    (click)="downloadErrors(job.jobId, 'csv', job.fileName)"
                    [disabled]="downloadingErrorJobId() === job.jobId"
                    class="btn-secondary text-xs px-2.5 py-1 text-red-700 border-red-200 hover:bg-red-50"
                  >
                    @if (downloadingErrorJobId() === job.jobId) {
                      Downloading...
                    } @else {
                      Download Errors (CSV)
                    }
                  </button>
                  <button
                    type="button"
                    (click)="downloadErrors(job.jobId, 'json', job.fileName)"
                    [disabled]="downloadingErrorJobId() === job.jobId"
                    class="btn-secondary text-xs px-2.5 py-1"
                  >
                    JSON
                  </button>
                </div>
              </div>
              @if (job.errorLog && job.errorLog.length > 0) {
                <div class="max-h-48 overflow-y-auto border border-red-100 rounded-lg bg-red-50/40">
                  <table class="min-w-full text-xs text-left divide-y divide-red-100">
                    <thead class="bg-red-50 text-red-800 sticky top-0">
                      <tr>
                        <th class="px-3 py-2 font-semibold">Row</th>
                        <th class="px-3 py-2 font-semibold">Product</th>
                        <th class="px-3 py-2 font-semibold">Category</th>
                        <th class="px-3 py-2 font-semibold">Error</th>
                      </tr>
                    </thead>
                    <tbody class="divide-y divide-red-100 text-slate-700">
                      @for (err of job.errorLog; track $index) {
                        <tr>
                          <td class="px-3 py-1.5 font-mono">#{{ err.row }}</td>
                          <td class="px-3 py-1.5">{{ err.productName || '-' }}</td>
                          <td class="px-3 py-1.5">{{ err.categoryName || '-' }}</td>
                          <td class="px-3 py-1.5 text-red-700">{{ err.error }}</td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              }
            </div>
          }

          <!-- SSE Stream Indicator -->
          <div class="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
            <div class="flex items-center gap-2">
              <span class="relative flex h-2 w-2">
                @if (job.status === 'PROCESSING' || job.status === 'PENDING') {
                  <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                  <span class="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                } @else {
                  <span class="relative inline-flex rounded-full h-2 w-2 bg-slate-400"></span>
                }
              </span>
              <span>
                {{
                  job.status === 'PROCESSING' || job.status === 'PENDING'
                    ? 'Connected to live EventSource SSE stream'
                    : 'Processing stream finished'
                }}
              </span>
            </div>

            @if (job.status === 'COMPLETED') {
              <span class="text-emerald-600 font-medium">✓ Upload Completed</span>
            }
          </div>

        </div>
      }

      <!-- Uploaded Files History List with Pagination -->
      <div class="space-y-4">
        <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div>
            <h2 class="text-lg font-bold text-slate-900">Uploaded Files History</h2>
            <p class="text-xs text-slate-500">
              Track every uploaded file, its ingestion progress, row counts, and any validation failures.
            </p>
          </div>
          <button
            type="button"
            (click)="jobsResource.reload()"
            class="btn-secondary text-xs px-3 py-1.5 self-start sm:self-auto"
          >
            Refresh List
          </button>
        </div>

        <!-- Filters Toolbar -->
        <div class="card p-4">
          <form (ngSubmit)="submitSearch()" class="flex flex-col md:flex-row md:items-center gap-3">
            <div class="relative flex-1">
              <div class="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-slate-400">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                </svg>
              </div>
              <input
                type="text"
                name="bulkSearchInput"
                class="form-input pl-9"
                placeholder="Search by file name..."
                [(ngModel)]="searchInput"
              />
            </div>

            <div class="w-full md:w-52">
              <select
                name="bulkStatusFilter"
                class="form-input"
                aria-label="Filter by status"
                [ngModel]="statusFilter()"
                (ngModelChange)="onStatusFilterChange($event)"
              >
                <option value="">All Statuses</option>
                <option value="COMPLETED">Completed</option>
                <option value="PROCESSING">Processing</option>
                <option value="PENDING">Pending</option>
                <option value="FAILED">Failed</option>
                <option value="INTERRUPTED">Interrupted</option>
              </select>
            </div>

            <div class="flex items-center gap-2 shrink-0">
              <button type="submit" class="btn-primary">
                Search
              </button>

              @if (searchInput || searchTerm()) {
                <button
                  type="button"
                  (click)="clearSearch()"
                  class="btn-secondary"
                >
                  Clear
                </button>
              }
            </div>
          </form>
        </div>

        @if (jobsResource.isLoading()) {
          <div class="card p-12 flex flex-col items-center justify-center text-slate-500">
            <div class="spinner"></div>
            <p class="mt-3 text-sm font-medium">Loading uploaded files...</p>
          </div>
        } @else if (jobsResource.error()) {
          <div class="card p-8 text-center border-red-200 bg-red-50/50">
            <h3 class="text-base font-semibold text-red-900">Failed to load uploaded files</h3>
            <p class="mt-1 text-sm text-red-600">Unable to retrieve upload job history from the server.</p>
            <button
              type="button"
              (click)="jobsResource.reload()"
              class="mt-4 btn-primary text-xs"
            >
              Retry
            </button>
          </div>
        } @else {
          <div class="card overflow-x-auto">
            <table class="data-table">
              <thead>
                <tr>
                  <th>File</th>
                  <th>Status</th>
                  <th>Progress</th>
                  <th>Rows Summary</th>
                  <th>Outcome</th>
                  <th>Uploaded At</th>
                  <th class="text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-100">
                @for (item of jobs(); track item.id) {
                  <tr class="hover:bg-slate-50 transition-colors">
                    <td>
                      <div class="font-semibold text-slate-900">{{ item.fileName }}</div>
                      <div class="text-xs text-slate-400 font-mono">
                        {{ item.id.slice(0, 8) }}...
                        @if (item.user?.email) {
                          <span>• {{ item.user?.email }}</span>
                        }
                      </div>
                    </td>

                    <td>
                      <span
                        class="text-xs px-2.5 py-0.5 rounded-full font-semibold"
                        [class.badge-pending]="item.status === 'PENDING'"
                        [class.badge-processing]="item.status === 'PROCESSING'"
                        [class.badge-completed]="item.status === 'COMPLETED'"
                        [class.badge-failed]="item.status === 'FAILED'"
                        [class.badge-interrupted]="item.status === 'INTERRUPTED'"
                      >
                        {{ item.status }}
                      </span>
                    </td>

                    <td class="min-w-[140px]">
                      <div class="flex items-center gap-2">
                        <div class="flex-1 bg-slate-100 rounded-full h-2 overflow-hidden">
                          <div
                            class="h-2 rounded-full transition-all duration-300"
                            [style.width.%]="item.percentage"
                            [class.bg-brand-600]="item.status === 'PENDING' || item.status === 'PROCESSING'"
                            [class.bg-emerald-500]="item.status === 'COMPLETED'"
                            [class.bg-red-500]="item.status === 'FAILED'"
                            [class.bg-orange-500]="item.status === 'INTERRUPTED'"
                          ></div>
                        </div>
                        <span class="text-xs font-semibold text-slate-700 w-9 text-right">{{ item.percentage }}%</span>
                      </div>
                    </td>

                    <td>
                      <div class="text-xs font-medium text-slate-900">
                        {{ item.processedRows }} / {{ item.totalRows }} imported
                      </div>
                      @if (item.failedRows > 0) {
                        <div class="text-xs font-semibold text-red-600">
                          {{ item.failedRows }} failed
                        </div>
                      }
                    </td>

                    <td class="whitespace-normal max-w-xs">
                      <span class="text-xs text-slate-600">
                        {{ getShortOutcome(item) }}
                      </span>
                    </td>

                    <td>
                      <span class="text-xs text-slate-500">{{ item.createdAt | date:'medium' }}</span>
                    </td>

                    <td class="text-right">
                      <div class="inline-flex items-center gap-2">
                        @if (item.status === 'PENDING' || item.status === 'PROCESSING') {
                          <button
                            type="button"
                            (click)="trackJob(item)"
                            class="btn-primary text-xs px-2.5 py-1"
                          >
                            Track Live
                          </button>
                        } @else {
                          <button
                            type="button"
                            (click)="openJobDetails(item)"
                            class="btn-secondary text-xs px-2.5 py-1"
                          >
                            Details
                          </button>
                        }

                        @if (item.failedRows > 0 || (item.errorLog && item.errorLog.length > 0)) {
                          <button
                            type="button"
                            (click)="downloadErrors(item.id, 'csv', item.fileName)"
                            [disabled]="downloadingErrorJobId() === item.id"
                            class="btn-secondary text-xs px-2.5 py-1 text-red-700 border-red-200 hover:bg-red-50"
                            title="Download error logs CSV"
                          >
                            {{ downloadingErrorJobId() === item.id ? 'Downloading...' : 'Errors CSV' }}
                          </button>
                        }

                        @if (item.status === 'INTERRUPTED' || item.status === 'FAILED') {
                          <button
                            type="button"
                            (click)="resumeJob(item.id)"
                            [disabled]="isResuming()"
                            class="btn-primary text-xs px-2.5 py-1"
                          >
                            Resume
                          </button>
                        }
                      </div>
                    </td>
                  </tr>
                } @empty {
                  <tr>
                    <td colspan="7" class="px-4 py-12 text-center text-slate-500">
                      <p class="text-sm font-medium">No uploaded files found.</p>
                      <p class="text-xs text-slate-400 mt-1">
                        Upload a CSV file above or adjust your search and status filters.
                      </p>
                    </td>
                  </tr>
                }
              </tbody>
            </table>

            <!-- Server-Side Pagination Footer -->
            <div class="px-4 py-3 bg-slate-50 border-t border-slate-200 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 text-sm text-slate-600">
              <div class="flex flex-wrap items-center gap-3">
                <span>
                  Showing page <strong class="text-slate-900">{{ page() }}</strong> of
                  <strong class="text-slate-900">{{ totalPages() }}</strong>
                  ({{ totalCount() }} total {{ totalCount() === 1 ? 'file' : 'files' }})
                </span>

                <div class="inline-flex items-center gap-1.5">
                  <label for="bulkLimitSelect" class="text-xs text-slate-500">Items Per Page:</label>
                  <select
                    id="bulkLimitSelect"
                    class="form-select-compact"
                    aria-label="Items Per Page"
                    [ngModel]="limit()"
                    (ngModelChange)="onLimitChange($event)"
                  >
                    <option [ngValue]="5">5</option>
                    <option [ngValue]="10">10</option>
                    <option [ngValue]="20">20</option>
                    <option [ngValue]="50">50</option>
                  </select>
                </div>
              </div>

              <div class="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  [disabled]="page() <= 1"
                  (click)="setPage(page() - 1)"
                  class="btn-secondary text-xs px-3 py-1.5"
                >
                  Previous
                </button>

                @for (token of visiblePages(); track token) {
                  @if (token === 'ellipsis-left' || token === 'ellipsis-right') {
                    <span class="px-1.5 text-xs text-slate-400 select-none">...</span>
                  } @else {
                    <button
                      type="button"
                      (click)="setPage(token)"
                      class="text-xs px-3 py-1.5 rounded-lg font-medium border transition-colors"
                      [class.bg-brand-600]="token === page()"
                      [class.text-white]="token === page()"
                      [class.border-brand-600]="token === page()"
                      [class.bg-white]="token !== page()"
                      [class.text-slate-700]="token !== page()"
                      [class.border-slate-300]="token !== page()"
                      [class.hover:bg-slate-100]="token !== page()"
                    >
                      {{ token }}
                    </button>
                  }
                }

                <button
                  type="button"
                  [disabled]="page() >= totalPages()"
                  (click)="setPage(page() + 1)"
                  class="btn-secondary text-xs px-3 py-1.5"
                >
                  Next
                </button>

                <form (ngSubmit)="jumpToPage()" class="inline-flex items-center gap-1.5 ml-2">
                  <label for="bulkJumpPage" class="text-xs text-slate-500">Go to:</label>
                  <input
                    id="bulkJumpPage"
                    name="bulkJumpPage"
                    type="number"
                    min="1"
                    [max]="totalPages()"
                    [(ngModel)]="jumpPageInput"
                    class="form-input w-16 py-1 px-2 text-xs text-center"
                  />
                  <button type="submit" class="btn-secondary text-xs px-2.5 py-1">
                    Go
                  </button>
                </form>
              </div>
            </div>
          </div>
        }
      </div>

      <!-- Instructions & CSV Template Reference -->
      <div class="card p-6 bg-slate-50/70 border border-slate-200">
        <h4 class="font-bold text-slate-900 text-sm">Upload Specifications:</h4>
        <ul class="mt-2 text-xs text-slate-600 space-y-1.5 list-disc list-inside">
          <li>Required CSV headers: <code>Product Name, Category Name, Price</code> (also supports <code>name, categoryName, price</code>)</li>
          <li>Transactions are committed in batches of 1,000 rows for high-throughput consistency.</li>
          <li>Invalid rows are counted under Failed / Skipped Rows and logged without terminating the overall job.</li>
          <li>If interrupted, click "Resume" to continue from the last committed row index.</li>
        </ul>
      </div>

      <!-- Job Details Modal -->
      @if (selectedJobDetail(); as detail) {
        <div class="modal-backdrop" (click)="onModalBackdropClick($event)">
          <div class="modal-content max-w-2xl p-6 max-h-[90vh] flex flex-col">
            <div class="flex items-start justify-between pb-4 border-b border-slate-100">
              <div>
                <div class="flex items-center gap-2">
                  <h3 class="text-lg font-bold text-slate-900">{{ detail.fileName }}</h3>
                  <span
                    class="text-xs px-2.5 py-0.5 rounded-full font-semibold"
                    [class.badge-pending]="detail.status === 'PENDING'"
                    [class.badge-processing]="detail.status === 'PROCESSING'"
                    [class.badge-completed]="detail.status === 'COMPLETED'"
                    [class.badge-failed]="detail.status === 'FAILED'"
                    [class.badge-interrupted]="detail.status === 'INTERRUPTED'"
                  >
                    {{ detail.status }}
                  </span>
                </div>
                <p class="text-xs text-slate-500 font-mono mt-1">Job ID: {{ detail.id }}</p>
              </div>
              <button
                type="button"
                (click)="closeJobDetails()"
                class="btn-icon"
                aria-label="Close modal"
              >
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div class="mt-4 space-y-4 overflow-y-auto pr-1">
              <div class="p-3 rounded-lg bg-slate-50 border border-slate-200 text-sm text-slate-700">
                {{ getOutcomeDescription(detail) }}
              </div>

              <div class="space-y-1.5">
                <div class="flex justify-between text-xs font-medium text-slate-600">
                  <span>Progress</span>
                  <span>{{ detail.percentage }}%</span>
                </div>
                <div class="w-full bg-slate-100 rounded-full h-2.5 overflow-hidden">
                  <div
                    class="h-2.5 rounded-full"
                    [style.width.%]="detail.percentage"
                    [class.bg-brand-600]="detail.status === 'PENDING' || detail.status === 'PROCESSING'"
                    [class.bg-emerald-500]="detail.status === 'COMPLETED'"
                    [class.bg-red-500]="detail.status === 'FAILED'"
                    [class.bg-orange-500]="detail.status === 'INTERRUPTED'"
                  ></div>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-3 text-center">
                <div class="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span class="text-xs text-slate-500">Imported</span>
                  <p class="text-base font-bold text-emerald-700">{{ detail.processedRows }}</p>
                </div>
                <div class="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span class="text-xs text-slate-500">Failed</span>
                  <p class="text-base font-bold" [class.text-red-600]="detail.failedRows > 0">{{ detail.failedRows }}</p>
                </div>
                <div class="p-3 bg-slate-50 rounded-lg border border-slate-100">
                  <span class="text-xs text-slate-500">Total Rows</span>
                  <p class="text-base font-bold text-slate-900">{{ detail.totalRows }}</p>
                </div>
              </div>

              <div class="text-xs text-slate-500 flex flex-wrap justify-between gap-2 pt-2 border-t border-slate-100">
                <span>Uploaded: {{ detail.createdAt | date:'medium' }}</span>
                <span>Updated: {{ detail.updatedAt | date:'medium' }}</span>
              </div>

              @if (detail.failedRows > 0 || (detail.errorLog && detail.errorLog.length > 0)) {
                <div>
                  <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-2">
                    <h4 class="text-xs font-semibold uppercase tracking-wider text-red-700">
                      Validation / Processing Errors ({{ detail.errorLog?.length || detail.failedRows }})
                    </h4>
                    <div class="flex items-center gap-2">
                      <button
                        type="button"
                        (click)="downloadErrors(detail.id, 'csv', detail.fileName)"
                        [disabled]="downloadingErrorJobId() === detail.id"
                        class="btn-secondary text-xs px-2.5 py-1 text-red-700 border-red-200 hover:bg-red-50"
                      >
                        {{ downloadingErrorJobId() === detail.id ? 'Downloading...' : 'Download CSV' }}
                      </button>
                      <button
                        type="button"
                        (click)="downloadErrors(detail.id, 'json', detail.fileName)"
                        [disabled]="downloadingErrorJobId() === detail.id"
                        class="btn-secondary text-xs px-2.5 py-1"
                      >
                        JSON
                      </button>
                    </div>
                  </div>
                  @if (detail.errorLog && detail.errorLog.length > 0) {
                    <div class="max-h-56 overflow-y-auto border border-red-100 rounded-lg bg-red-50/40">
                      <table class="min-w-full text-xs text-left divide-y divide-red-100">
                        <thead class="bg-red-50 text-red-800 sticky top-0">
                          <tr>
                            <th class="px-3 py-2 font-semibold">Row</th>
                            <th class="px-3 py-2 font-semibold">Product</th>
                            <th class="px-3 py-2 font-semibold">Category</th>
                            <th class="px-3 py-2 font-semibold">Error</th>
                          </tr>
                        </thead>
                        <tbody class="divide-y divide-red-100 text-slate-700">
                          @for (err of detail.errorLog; track $index) {
                            <tr>
                              <td class="px-3 py-1.5 font-mono">#{{ err.row }}</td>
                              <td class="px-3 py-1.5">{{ err.productName || '-' }}</td>
                              <td class="px-3 py-1.5">{{ err.categoryName || '-' }}</td>
                              <td class="px-3 py-1.5 text-red-700">{{ err.error }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  }
                </div>
              }
            </div>

            <div class="mt-5 pt-4 border-t border-slate-100 flex justify-end gap-2">
              @if (detail.status === 'INTERRUPTED' || detail.status === 'FAILED') {
                <button
                  type="button"
                  class="btn-primary text-xs"
                  [disabled]="isResuming()"
                  (click)="resumeJob(detail.id); closeJobDetails()"
                >
                  Resume Processing
                </button>
              }
              <button type="button" class="btn-secondary text-xs" (click)="closeJobDetails()">
                Close
              </button>
            </div>
          </div>
        </div>
      }

    </div>
  `
})
export class BulkUploadComponent implements OnDestroy {
  private bulkService = inject(BulkUploadService);
  private toast = inject(ToastService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);

  isDragging = signal<boolean>(false);
  isUploading = signal<boolean>(false);
  uploadingFileName = signal<string>('');
  uploadingFileSize = signal<string>('');
  isResuming = signal<boolean>(false);
  downloadingErrorJobId = signal<string | null>(null);
  activeJob = signal<JobProgressEvent | null>(null);
  selectedJobDetail = signal<BulkUploadJobRecord | null>(null);

  // Paginated Upload History Query Signals (initialized from URL query params)
  private initialParams = this.route.snapshot.queryParamMap;
  page = signal<number>(parsePositiveInt(this.initialParams.get('page'), 1));
  limit = signal<number>(parsePositiveInt(this.initialParams.get('limit'), 10, 100));
  searchTerm = signal<string>(this.initialParams.get('search') ?? '');
  searchInput = this.searchTerm();
  statusFilter = signal<BulkJobStatus | ''>(
    this.parseStatusParam(this.initialParams.get('status'))
  );
  jumpPageInput = this.page();

  jobsResource = rxResource({
    params: () =>
      ({
        page: this.page(),
        limit: this.limit(),
        search: this.searchTerm(),
        status: this.statusFilter(),
      }) as BulkJobQueryParams,
    stream: ({ params }) => this.bulkService.getJobs(params),
  });

  jobs = computed<BulkUploadJobRecord[]>(() => {
    const val = this.jobsResource.value();
    return Array.isArray(val?.data) ? val.data : [];
  });

  totalCount = computed(() => this.jobsResource.value()?.pagination?.total ?? 0);
  totalPages = computed(() => Math.max(1, this.jobsResource.value()?.pagination?.totalPages ?? 1));
  visiblePages = computed(() => buildPaginationTokens(this.page(), this.totalPages()));

  private sseSubscription?: Subscription;

  constructor() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed())
      .subscribe((params) => {
        this.applyQueryParams(params);
      });
  }

  ngOnDestroy(): void {
    this.sseSubscription?.unsubscribe();
  }

  private parseStatusParam(raw: string | null): BulkJobStatus | '' {
    const upper = raw?.toUpperCase();
    return VALID_BULK_STATUSES.includes(upper as BulkJobStatus) ? (upper as BulkJobStatus) : '';
  }

  private applyQueryParams(params: ParamMap): void {
    const nextPage = parsePositiveInt(params.get('page'), 1);
    const nextLimit = parsePositiveInt(params.get('limit'), 10, 100);
    const nextSearch = params.get('search') ?? '';
    const nextStatus = this.parseStatusParam(params.get('status'));

    this.page.set(nextPage);
    this.jumpPageInput = nextPage;
    this.limit.set(nextLimit);
    this.searchTerm.set(nextSearch);
    this.searchInput = nextSearch;
    this.statusFilter.set(nextStatus);
  }

  private syncUrlQueryParams(overrides?: {
    page?: number;
    limit?: number;
    search?: string;
    status?: BulkJobStatus | '';
  }): void {
    const nextPage = overrides?.page ?? this.page();
    const nextLimit = overrides?.limit ?? this.limit();
    const nextSearch = (overrides?.search ?? this.searchTerm()).trim();
    const nextStatus = overrides?.status ?? this.statusFilter();

    this.router.navigate([], {
      relativeTo: this.route,
      queryParams: {
        page: nextPage > 1 ? nextPage : null,
        limit: nextLimit !== 10 ? nextLimit : null,
        search: nextSearch || null,
        status: nextStatus || null,
      },
      queryParamsHandling: 'merge',
    });
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (!this.isUploading()) {
      this.isDragging.set(true);
    }
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);

    if (this.isUploading()) {
      return;
    }

    if (event.dataTransfer && event.dataTransfer.files.length > 0) {
      const file = event.dataTransfer.files[0];
      this.handleFile(file);
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const file = input.files[0];
      this.handleFile(file);
      input.value = '';
    }
  }

  private handleFile(file: File): void {
    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith('.csv') && !fileName.endsWith('.xlsx')) {
      this.toast.showError('Invalid file type. Please upload a .csv or .xlsx file.');
      return;
    }

    this.isUploading.set(true);
    this.uploadingFileName.set(file.name);
    this.uploadingFileSize.set(this.formatFileSize(file.size));

    this.bulkService.uploadFile(file).subscribe({
      next: (res) => {
        this.isUploading.set(false);
        const data = res.data;

        if (!data?.jobId) {
          this.toast.showError('Unexpected server response: missing upload job ID.');
          return;
        }

        const initialProgress: JobProgressEvent = {
          jobId: data.jobId,
          fileName: data.fileName || file.name,
          status: data.status,
          processedRows: data.processedRows ?? 0,
          failedRows: data.failedRows ?? 0,
          totalRows: data.totalRows ?? 0,
          percentage: data.percentage ?? (data.status === 'COMPLETED' ? 100 : 0),
          message: data.message,
          duplicate: data.duplicate,
        };

        this.activeJob.set(initialProgress);
        this.page.set(1);
        this.jumpPageInput = 1;
        this.syncUrlQueryParams({ page: 1 });
        this.jobsResource.reload();

        if (data.duplicate && data.status === 'COMPLETED') {
          this.toast.showInfo(data.message || 'Identical file was already uploaded previously.');
          this.syncJobDetails(data.jobId);
          return;
        }

        this.toast.showSuccess(`Upload accepted for "${initialProgress.fileName}"`);

        if (data.status === 'COMPLETED' || data.status === 'FAILED') {
          this.syncJobDetails(data.jobId);
        } else {
          this.startSSETracking(data.jobId);
        }
      },
      error: () => {
        this.isUploading.set(false);
      }
    });
  }

  private startSSETracking(jobId: string): void {
    this.sseSubscription?.unsubscribe();

    this.sseSubscription = this.bulkService.watchJobProgress(jobId).subscribe({
      next: (progress) => {
        this.activeJob.update((prev) => ({
          ...(prev ?? {}),
          ...progress,
          fileName: progress.fileName || prev?.fileName,
          percentage: progress.percentage ?? 0,
        }));
      },
      complete: () => {
        const current = this.activeJob();
        if (current?.status === 'FAILED') {
          this.toast.showError('Bulk product processing failed.');
        } else if (current && current.failedRows > 0) {
          this.toast.showWarning(
            `Completed with ${current.processedRows} imported and ${current.failedRows} failed rows.`
          );
        } else {
          this.toast.showSuccess('Bulk product processing completed!');
        }
        this.syncJobDetails(jobId);
        this.jobsResource.reload();
      },
      error: (err) => {
        console.error('SSE Stream Error:', err);
        this.syncJobDetails(jobId);
        this.jobsResource.reload();
        this.toast.showWarning('Live stream disconnected; refreshed latest status from server.');
      }
    });
  }

  private syncJobDetails(jobId: string): void {
    this.bulkService.getJobStatus(jobId).subscribe({
      next: (res) => {
        const job = res.data?.job;
        if (!job) return;
        this.activeJob.update((prev) => {
          if (!prev || prev.jobId !== job.id) {
            return prev;
          }
          return {
            ...prev,
            jobId: job.id,
            fileName: job.fileName,
            status: job.status,
            processedRows: job.processedRows,
            failedRows: job.failedRows,
            totalRows: job.totalRows,
            percentage: job.percentage,
            errorLog: job.errorLog,
          };
        });
      }
    });
  }

  trackJob(job: BulkUploadJobRecord): void {
    this.activeJob.set({
      jobId: job.id,
      fileName: job.fileName,
      status: job.status,
      processedRows: job.processedRows,
      failedRows: job.failedRows,
      totalRows: job.totalRows,
      percentage: job.percentage,
      errorLog: job.errorLog,
    });
    this.startSSETracking(job.id);
  }

  openJobDetails(job: BulkUploadJobRecord): void {
    this.selectedJobDetail.set(job);
    this.bulkService.getJobStatus(job.id).subscribe({
      next: (res) => {
        if (res.data?.job) {
          this.selectedJobDetail.set(res.data.job);
        }
      }
    });
  }

  closeJobDetails(): void {
    this.selectedJobDetail.set(null);
  }

  onModalBackdropClick(event: MouseEvent): void {
    if (event.target === event.currentTarget) {
      this.closeJobDetails();
    }
  }

  dismissActiveJob(): void {
    this.sseSubscription?.unsubscribe();
    this.activeJob.set(null);
  }

  resumeJob(jobId: string): void {
    this.isResuming.set(true);
    this.bulkService.resumeJob(jobId).subscribe({
      next: () => {
        this.isResuming.set(false);
        this.toast.showSuccess('Job resumed successfully');
        this.jobsResource.reload();
        this.startSSETracking(jobId);
      },
      error: () => {
        this.isResuming.set(false);
      }
    });
  }

  downloadErrors(jobId: string, format: 'csv' | 'json' = 'csv', fileName?: string): void {
    this.downloadingErrorJobId.set(jobId);
    this.bulkService.downloadErrorLogs(jobId, format, fileName).subscribe({
      next: () => {
        this.downloadingErrorJobId.set(null);
        this.toast.showSuccess(`Error log (${format.toUpperCase()}) downloaded successfully.`);
      },
      error: () => {
        this.downloadingErrorJobId.set(null);
      }
    });
  }

  submitSearch(): void {
    const trimmed = this.searchInput.trim();
    this.searchInput = trimmed;
    this.searchTerm.set(trimmed);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ search: trimmed, page: 1 });
  }

  clearSearch(): void {
    this.searchInput = '';
    if (this.searchTerm()) {
      this.searchTerm.set('');
      this.page.set(1);
      this.jumpPageInput = 1;
      this.syncUrlQueryParams({ search: '', page: 1 });
    }
  }

  onStatusFilterChange(status: BulkJobStatus | ''): void {
    this.statusFilter.set(status);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ status, page: 1 });
  }

  onLimitChange(newLimit: number): void {
    const normalized = Math.min(100, Math.max(1, Number(newLimit) || 10));
    this.limit.set(normalized);
    this.page.set(1);
    this.jumpPageInput = 1;
    this.syncUrlQueryParams({ limit: normalized, page: 1 });
  }

  setPage(p: number): void {
    const target = Math.min(Math.max(1, Math.floor(p)), this.totalPages());
    this.page.set(target);
    this.jumpPageInput = target;
    this.syncUrlQueryParams({ page: target });
  }

  jumpToPage(): void {
    const parsed = Number(this.jumpPageInput);
    if (!Number.isFinite(parsed)) {
      this.jumpPageInput = this.page();
      return;
    }
    this.setPage(parsed);
  }

  getOutcomeDescription(job: {
    status: BulkJobStatus;
    processedRows: number;
    failedRows: number;
    totalRows: number;
    duplicate?: boolean;
    message?: string;
    error?: string;
  }): string {
    if (job.duplicate && job.status === 'COMPLETED') {
      return `Duplicate file detected: identical content was already uploaded previously (${job.processedRows} of ${job.totalRows} rows imported).`;
    }

    switch (job.status) {
      case 'PENDING':
        return 'File uploaded and queued. Waiting for background worker to start row ingestion...';
      case 'PROCESSING':
        return `Actively processing rows in batches (${job.processedRows} imported, ${job.failedRows} failed out of ${job.totalRows} total rows).`;
      case 'COMPLETED':
        if (job.failedRows > 0) {
          return `Ingestion completed with partial validation errors: ${job.processedRows} rows imported, ${job.failedRows} invalid rows skipped out of ${job.totalRows} total rows.`;
        }
        return `Ingestion completed successfully: all ${job.processedRows} rows were imported into the catalog.`;
      case 'FAILED':
        return job.error
          ? `Processing failed: ${job.error}`
          : `Processing failed after ${job.processedRows} imported and ${job.failedRows} failed rows.`;
      case 'INTERRUPTED':
        return `Processing was interrupted at ${job.processedRows} imported rows. You can resume from the last committed batch.`;
      default:
        return job.message || 'Status updated.';
    }
  }

  getShortOutcome(job: BulkUploadJobRecord): string {
    switch (job.status) {
      case 'PENDING':
        return 'Queued for processing';
      case 'PROCESSING':
        return `Processing (${job.processedRows}/${job.totalRows})`;
      case 'COMPLETED':
        return job.failedRows > 0
          ? `Imported ${job.processedRows}, skipped ${job.failedRows} invalid`
          : `All ${job.processedRows} rows imported`;
      case 'FAILED':
        return job.errorLog?.length
          ? job.errorLog[job.errorLog.length - 1].error
          : 'Processing failed';
      case 'INTERRUPTED':
        return `Interrupted at ${job.processedRows} rows`;
      default:
        return job.status;
    }
  }

  private formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
