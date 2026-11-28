import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({ providedIn: 'root' })
export class ReportService {
  private http = inject(HttpClient);
  private apiUrl = `${environment.apiUrl}/products/export`;

  private getClientTimeZone(): string {
    try {
      return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
    } catch {
      return 'Asia/Kolkata';
    }
  }

  downloadReportBlob(format: 'csv' | 'xlsx'): Observable<Blob> {
    const params = new HttpParams()
      .set('format', format)
      .set('tz', this.getClientTimeZone());

    return this.http.get(this.apiUrl, {
      params,
      responseType: 'blob'
    });
  }

  downloadReport(format: 'csv' | 'xlsx'): Observable<Blob> {
    return this.downloadReportBlob(format).pipe(
      tap((blob) => {
        if (typeof window !== 'undefined') {
          const url = window.URL.createObjectURL(blob);
          const a = document.createElement('a');
          const dateStr = new Date().toISOString().split('T')[0];
          a.href = url;
          a.download = `product_catalog_report_${dateStr}.${format}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          window.URL.revokeObjectURL(url);
        }
      })
    );
  }
}
