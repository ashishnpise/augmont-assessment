import { PaginationMetadata } from './pagination.model';

export type BulkJobStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED' | 'INTERRUPTED';

export interface RowErrorItem {
  row: number;
  productName?: string;
  categoryName?: string;
  price?: unknown;
  error: string;
}

export interface JobProgressEvent {
  jobId: string;
  fileName?: string;
  processedRows: number;
  totalRows: number;
  failedRows: number;
  percentage: number;
  status: BulkJobStatus;
  message?: string;
  duplicate?: boolean;
  error?: string;
  errorLog?: RowErrorItem[];
}

export interface BulkUploadJobRecord {
  id: string;
  jobId?: string;
  userId?: string | null;
  fileName: string;
  fileHash?: string | null;
  status: BulkJobStatus;
  totalRows: number;
  processedRows: number;
  failedRows: number;
  percentage: number;
  errorLog?: RowErrorItem[];
  createdAt: string;
  updatedAt: string;
  user?: {
    id: string;
    email: string;
    role: string;
  } | null;
}

export interface BulkUploadInitiateResponse {
  success: boolean;
  data: {
    jobId: string;
    status: BulkJobStatus;
    fileName?: string;
    processedRows?: number;
    failedRows?: number;
    totalRows?: number;
    percentage?: number;
    duplicate?: boolean;
    message?: string;
  };
}

export interface BulkJobDetailResponse {
  success: boolean;
  data: {
    job: BulkUploadJobRecord;
  };
}

export interface BulkJobQueryParams {
  page?: number;
  limit?: number;
  status?: BulkJobStatus | '';
  search?: string;
}

export interface BulkUploadListResponse {
  success: boolean;
  data: BulkUploadJobRecord[];
  pagination: PaginationMetadata;
}
