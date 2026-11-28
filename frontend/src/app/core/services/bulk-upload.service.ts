import { Injectable, inject, NgZone } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import {
  JobProgressEvent,
  BulkUploadInitiateResponse,
  BulkJobQueryParams,
  BulkUploadListResponse,
  BulkJobDetailResponse,
} from '../models/bulk-job.model';

@Injectable({ providedIn: 'root' })
export class BulkUploadService {
  private http = inject(HttpClient);
  private authService = inject(AuthService);
  private zone = inject(NgZone);
  private apiUrl = `${environment.apiUrl}/products/bulk-upload`;

  uploadFile(file: File): Observable<BulkUploadInitiateResponse> {
    const formData = new FormData();
    formData.append('file', file);
    return this.http.post<BulkUploadInitiateResponse>(this.apiUrl, formData);
  }

  getJobs(params?: BulkJobQueryParams): Observable<BulkUploadListResponse> {
    let httpParams = new HttpParams();

    if (params) {
      if (params.page !== undefined && params.page !== null) {
        httpParams = httpParams.set('page', params.page.toString());
      }
      if (params.limit !== undefined && params.limit !== null) {
        httpParams = httpParams.set('limit', params.limit.toString());
      }
      if (params.status) {
        httpParams = httpParams.set('status', params.status);
      }
      if (params.search && params.search.trim()) {
        httpParams = httpParams.set('search', params.search.trim());
      }
    }

    return this.http.get<BulkUploadListResponse>(this.apiUrl, { params: httpParams });
  }

  getJobStatus(jobId: string): Observable<BulkJobDetailResponse> {
    return this.http.get<BulkJobDetailResponse>(`${this.apiUrl}/${jobId}`);
  }

  watchJobProgress(jobId: string): Observable<JobProgressEvent> {
    return new Observable<JobProgressEvent>((observer) => {
      const token = this.authService.token();
      const url = `${this.apiUrl}/${jobId}/progress`;
      const abortController = new AbortController();
      let completed = false;

      const dispatchEvent = (eventType: string, rawData: string) => {
        if (!rawData) return;
        if (eventType === 'complete') {
          completed = true;
          try {
            const data: JobProgressEvent = JSON.parse(rawData);
            this.zone.run(() => {
              observer.next(data);
              observer.complete();
            });
          } catch (err) {
            console.error('Error parsing SSE complete data:', err);
            this.zone.run(() => observer.complete());
          }
          abortController.abort();
          return;
        }

        if (eventType === 'error') {
          let message = 'Stream error';
          try {
            const parsed = JSON.parse(rawData);
            if (parsed?.message) message = parsed.message;
          } catch {
            // ignore non-JSON error payload
          }
          this.zone.run(() => observer.error(new Error(message)));
          abortController.abort();
          return;
        }

        try {
          const data: JobProgressEvent = JSON.parse(rawData);
          this.zone.run(() => observer.next(data));
        } catch (err) {
          console.error('Error parsing SSE progress data:', err);
        }
      };

      const startStream = async () => {
        try {
          const response = await fetch(url, {
            method: 'GET',
            headers: {
              Accept: 'text/event-stream',
              ...(token ? { Authorization: `Bearer ${token}` } : {}),
            },
            signal: abortController.signal,
          });

          if (!response.ok || !response.body) {
            throw new Error(`SSE connection failed with HTTP ${response.status}`);
          }

          const reader = response.body.getReader();
          const decoder = new TextDecoder('utf-8');
          let buffer = '';

          while (true) {
            const { value, done } = await reader.read();
            if (done) break;

            buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');

            let boundaryIndex = buffer.indexOf('\n\n');
            while (boundaryIndex !== -1) {
              const rawFrame = buffer.slice(0, boundaryIndex);
              buffer = buffer.slice(boundaryIndex + 2);

              let eventType = 'message';
              const dataLines: string[] = [];

              for (const line of rawFrame.split('\n')) {
                if (!line || line.startsWith(':')) continue;
                if (line.startsWith('event:')) {
                  eventType = line.slice(6).trim();
                } else if (line.startsWith('data:')) {
                  dataLines.push(line.slice(5).trimStart());
                }
              }

              if (dataLines.length > 0) {
                dispatchEvent(eventType, dataLines.join('\n'));
              }

              if (completed || abortController.signal.aborted) {
                return;
              }
              boundaryIndex = buffer.indexOf('\n\n');
            }
          }

          if (!completed && !abortController.signal.aborted) {
            this.zone.run(() => observer.complete());
          }
        } catch (err: any) {
          if (err?.name === 'AbortError' || completed) {
            return;
          }
          this.zone.run(() => observer.error(err));
        }
      };

      void startStream();

      return () => {
        abortController.abort();
      };
    });
  }

  resumeJob(jobId: string): Observable<BulkUploadInitiateResponse> {
    return this.http.post<BulkUploadInitiateResponse>(`${this.apiUrl}/${jobId}/resume`, {});
  }

  downloadErrorLogs(
    jobId: string,
    format: 'csv' | 'json' = 'csv',
    fileName?: string
  ): Observable<Blob> {
    return this.http
      .get(`${this.apiUrl}/${jobId}/errors?format=${format}`, {
        responseType: 'blob',
      })
      .pipe(
        tap((blob) => {
          if (typeof window !== 'undefined') {
            const baseName = fileName
              ? fileName.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9_-]/g, '_') || 'upload'
              : `job_${jobId.slice(0, 8)}`;
            const url = window.URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `${baseName}_errors.${format}`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            window.URL.revokeObjectURL(url);
          }
        })
      );
  }
}
