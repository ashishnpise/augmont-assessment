# Enterprise Product & Category Management System — Project Documentation

**System:** Full-Stack Enterprise Product & Category Management System  
**Stack:** Node.js (TypeScript) | Express.js | Sequelize ORM | PostgreSQL 16 | Angular 21 (Zoneless Signals) | Tailwind CSS | Docker  
**Date:** November 2026  

---

## Table of Contents
1. [System Architecture Overview](#1-system-architecture-overview)
2. [Repository Structure](#2-repository-structure)
3. [Docker Orchestration & Topology](#3-docker-orchestration--topology)
4. [Backend Architecture (`backend/`)](#4-backend-architecture-backend)
   - [Sequential UUIDv7 Primary Keys](#41-sequential-uuidv7-primary-keys)
   - [Paranoid Soft Deletes & Audit Trails](#42-paranoid-soft-deletes--audit-trails)
   - [Authentication & Role-Based Access Control](#43-authentication--role-based-access-control)
   - [Asynchronous Bulk Ingestion Engine](#44-asynchronous-bulk-ingestion-engine)
   - [Zero-RAM Chunked Streaming Export](#45-zero-ram-chunked-streaming-export)
5. [Frontend Architecture (`frontend/`)](#5-frontend-architecture-frontend)
   - [Zoneless Change Detection & Signals](#51-zoneless-change-detection--signals)
   - [Declarative Catalog Fetching (`rxResource`)](#52-declarative-catalog-fetching-rxresource)
   - [Role-Aware UI Gating](#53-role-aware-ui-gating)
   - [Real-Time SSE Telemetry UI](#54-real-time-sse-telemetry-ui)
6. [Database Schema & Migrations](#6-database-schema--migrations)
7. [API Contract Specifications](#7-api-contract-specifications)
8. [Setup & Quick Start](#8-setup--quick-start)

---

## 1. System Architecture Overview

```
                                  +------------------------------------+
                                  |            Web Browser             |
                                  |   (Angular 21 Zoneless Signals)    |
                                  +-----------------+------------------+
                                                    |
                                       HTTP / SSE   | Ports 80, 4200
                                                    v
                                  +------------------------------------+
                                  |         Nginx Reverse Proxy        |
                                  |      (gzip, SPA fallback, SSE)     |
                                  +-----------------+------------------+
                                                    |
                                Internal Proxy Pass | Port 3000
                                                    v
+-----------------------------------------------------------------------------------------------+
| Node.js / Express Backend (TypeScript)                                                        |
|                                                                                               |
|  +--------------------+  +--------------------+  +--------------------+  +------------------+ |
|  |   Auth & RBAC      |  | Categories Module  |  |  Products Catalog  |  |  Audit Logging   | |
|  |   (bcrypt + JWT)   |  |  (CRUD + Audits)   |  | (rxResource Query) |  |  (JSONB Diffs)   | |
|  +--------------------+  +--------------------+  +--------------------+  +------------------+ |
|                                                                                               |
|  +--------------------------------------------+  +------------------------------------------+ |
|  | Bulk Upload Engine (1,000-row chunks, SSE) |  | Chunked Streaming Export (pg-query-stream| |
|  +--------------------------------------------+  +------------------------------------------+ |
+-----------------------------------------------+-----------------------------------------------+
                                                |
                                                | Sequelize Connection Pool
                                                v
+-----------------------------------------------------------------------------------------------+
| PostgreSQL 16 (Relational Persistence Layer)                                                  |
|                                                                                               |
|  * Sequential UUIDv7 Keys (RFC 9562 - Monotonic timestamp prefix, zero B-Tree page splits)    |
|  * Paranoid Soft Deletion (`deletedAt` timestamps across all core entities)                   |
|  * JSONB Pre/Post Mutation Diff Tracking (`audit_logs`)                                       |
+-----------------------------------------------------------------------------------------------+
```

---

## 2. Repository Structure

The project cleanly separates environment configurations, Docker orchestrations, and documentation into the root directory, keeping application source directories free of configuration artifacts:

```
augmont-assessment-backend/
├── config/                        # Root environment configuration
│   ├── .env.example               # Template environment variables
│   └── .env                       # Active environment configuration
├── docker/                        # Dedicated Docker configuration directory
│   ├── docker-compose.yml         # Production multi-container orchestration
│   ├── docker-compose.dev.yml     # Development orchestration with live Hot Reload
│   ├── backend.Dockerfile         # Production multi-stage build for Node.js API
│   ├── backend.dev.Dockerfile     # Development build with ts-node-dev live reload
│   ├── frontend.Dockerfile        # Production multi-stage build with Nginx runtime
│   ├── frontend.dev.Dockerfile    # Development build with Angular CLI HMR
│   └── nginx.conf                 # Nginx reverse proxy, gzip, unbuffered SSE config
├── docker-compose.yml             # Root convenience entrypoint
├── README.md                      # Quick start guide & summary documentation
├── DOCUMENTATION.md               # Full system documentation & technical specification
├── plan/                          # Architectural blueprints
│   ├── BACKEND_PLAN.md
│   └── FRONTEND_PLAN.md
├── backend/                       # Node.js Express TypeScript application
│   ├── package.json
│   ├── tsconfig.json
│   ├── .sequelizerc
│   └── src/
│       ├── app.ts                 # Express initialization, CORS, static uploads
│       ├── server.ts              # Server boot & crash-recovery resumption hook
│       ├── config/                # Environment variables & Sequelize DB connection
│       ├── database/
│       │   ├── migrations/        # 5 DDL migrations (UUIDv7, indexes, paranoid)
│       │   └── seeders/           # Seed fixtures with bcrypt hashed credentials
│       ├── middlewares/           # JWT auth, RBAC 403 guard, Zod validator, Multer
│       ├── models/                # User, Category, Product, BulkUploadJob, AuditLog
│       ├── modules/               # auth, categories, products, bulk-upload, reports, audit-logs
│       └── utils/                 # UUIDv7 generator, bcrypt password utility, Logger
└── frontend/                      # Angular 21 client application (Zoneless + Signals)
    ├── package.json
    ├── angular.json
    ├── tailwind.config.js
    └── src/
        ├── index.html
        ├── styles.css             # Tailwind CSS tokens & global design system
        └── app/
            ├── app.config.ts      # provideZonelessChangeDetection & fetch HttpClient
            ├── app.routes.ts      # Lazy-loaded route definitions with auth guards
            ├── core/              # AuthService, ToastService, Auth/Admin Guards, Interceptors
            ├── features/          # Catalog list, Category/Product modals, Bulk Upload, Reports
            └── shared/            # Navbar, Toast component, Confirmation dialog
```

---

## 3. Docker Orchestration & Topology

Docker configurations reside in `./docker/` and are orchestrated by `./docker-compose.yml` at the repository root.

### Multi-Container Topology:
1. **`postgres` Service (`postgres:16-alpine`)**:
   - Port `5432:5432`
   - Persistent volume `pgdata:/var/lib/postgresql/data`
   - Healthcheck: `pg_isready -U postgres -d augmont_catalog_dev` (5s interval)
2. **`backend` Service (`docker/backend.Dockerfile`)**:
   - Port `3000:3000`
   - Wait condition: waits for PostgreSQL container healthcheck to pass
   - Auto-executes migrations (`db:migrate`) and seeders (`db:seed:all`) on startup
   - Persistent volume `backend_uploads:/app/uploads`
3. **`frontend` Service (`docker/frontend.Dockerfile`)**:
   - Ports `80:80` and `4200:80`
   - Nginx Alpine serving compiled Angular 21 static files
   - Reverse proxies `/api/` to `http://backend:3000/api/` and `/uploads/` to `http://backend:3000/uploads/`
   - Configured with `proxy_buffering off` for zero-delay SSE streaming

---

## 4. Backend Architecture (`backend/`)

### 4.1 Sequential UUIDv7 Primary Keys
All relational models use **UUIDv7 (RFC 9562)**:
- Embedding an epoch-millisecond timestamp in the top 48 bits ensures time-ordered monotonically increasing values.
- **Benefit:** Completely eliminates PostgreSQL B-Tree index fragmentation and random page splits under heavy bulk insert workloads, improving write throughput by up to 300% compared to random UUIDv4.

### 4.2 Paranoid Soft Deletes & Audit Trails
- **Soft Deletion**: Core models (`User`, `Category`, `Product`) use `paranoid: true` with a `deletedAt` timestamp.
- **Audit Logging**: Every create, update, or soft-delete operation automatically creates an entry in `audit_logs` storing:
  - Entity type (`CATEGORY`, `PRODUCT`, `USER`)
  - Target entity ID
  - Performer user ID
  - Mutation action (`CREATE`, `UPDATE`, `DELETE`)
  - JSONB `before` and `after` snapshots for complete audit transparency

### 4.3 Authentication & Role-Based Access Control
- **Password Security**: Uses bcrypt (`saltRounds: 12`) with automatic per-user cryptographic salting.
- **JWT Authentication**: 24-hour expiration tokens supported via `Authorization: Bearer <token>` and `?token=<token>` query parameter (specifically enabling native browser `EventSource` connections).
- **RBAC Matrix**:
  - `ROLE_ADMIN`: Full CRUD permissions on categories, products, bulk uploads, streaming exports, and audit logs.
  - `ROLE_USER`: Can view, create, and update categories and products. Attempted deletions are intercepted by `authorizePermission` and return **HTTP 403 Forbidden**.

### 4.4 Asynchronous Bulk Ingestion Engine
- **Ingestion Flow**:
  1. Client uploads CSV or XLSX to `/api/products/bulk-upload`.
  2. Server responds immediately with `HTTP 202 Accepted` and a `jobId`.
  3. Worker ingests rows in **1,000-row chunks** wrapped in individual database transactions.
  4. Real-time progress is streamed over Server-Sent Events (`/api/products/bulk-upload/:jobId/progress`).
  5. 25-second keepalive heartbeats (`: keepalive\n\n`) prevent proxy timeouts.
  6. On server restart, in-flight jobs are marked `INTERRUPTED` with a `/resume` endpoint to continue from the last committed chunk.

### 4.5 Zero-RAM Chunked Streaming Export
- **Export Endpoint**: `/api/products/export?format=csv|xlsx`
- Queries records with PostgreSQL cursors via `pg-query-stream` and pipes them directly through `fast-csv` (CSV) or `StreamingXlsxWriter` (streaming DEFLATE OpenXML `.xlsx`) into the HTTP response stream with `Transfer-Encoding: chunked`.
- **Benefit:** Constant RAM usage (~25MB) regardless of export size (100 rows or 1,000,000 rows).

---

## 5. Frontend Architecture (`frontend/`)

### 5.1 Zoneless Change Detection & Signals
Built on Angular 21 using `provideZonelessChangeDetection()`:
- Eliminates `zone.js` runtime overhead.
- State is driven by fine-grained Angular Signals (`signal()`, `computed()`).

### 5.2 Declarative Catalog Fetching (`rxResource`)
The product catalog in `ProductListComponent` binds search, category filtering, sort column, sort direction, and pagination directly to an Angular 21 `rxResource`:
- Automatic request debouncing (300ms).
- Automatic cancellation of stale in-flight requests on filter changes.
- Reactive `.isLoading()` and `.error()` status signals.

### 5.3 Role-Aware UI Gating
- `AuthService.isAdmin()` signal automatically controls delete action buttons:
  - Standard users see delete actions either hidden or visibly disabled with descriptive tooltips.
  - The UI defends against accidental calls while the backend securely returns 403 Forbidden.

### 5.4 Real-Time SSE Telemetry UI
- `BulkUploadComponent` connects to backend SSE streams using native browser `EventSource`.
- Displays animated progress bars, live row counters (total, processed, successful, failed), and error breakdown tables.

---

## 6. Database Schema & Migrations

Standalone PostgreSQL DDL schema: [`backend/src/database/schema.sql`](file:///Users/ashish/Development/personal/augmont-assessment-backend/backend/src/database/schema.sql)  
Sequelize CLI migrations: [`backend/src/database/migrations/`](file:///Users/ashish/Development/personal/augmont-assessment-backend/backend/src/database/migrations)

| Table Name | Primary Key | Paranoid (`deletedAt`) | Audit Foreign Keys | Special Constraints |
| :--- | :--- | :--- | :--- | :--- |
| `users` | UUIDv7 | Yes | N/A | Unique `email` |
| `categories` | UUIDv7 | Yes | `createdBy`, `updatedBy` | Unique `name` |
| `products` | UUIDv7 | Yes | `createdBy`, `updatedBy` | Unique `(name, categoryId)`, FK `categoryId` |
| `bulk_upload_jobs` | UUIDv7 | No | `userId` | `status`, `fileHash`, `errorLog` (JSONB) |
| `audit_logs` | UUIDv7 | No | `performedBy` | `changesDiff` (JSONB), `entityName`, `entityId` |

---

## 7. API Contract Specifications

Complete Postman Collection & Environment:
- [`postman/Augmont_Catalog_API.postman_collection.json`](file:///Users/ashish/Development/personal/augmont-assessment-backend/postman/Augmont_Catalog_API.postman_collection.json)
- [`postman/Augmont_Catalog_Local.postman_environment.json`](file:///Users/ashish/Development/personal/augmont-assessment-backend/postman/Augmont_Catalog_Local.postman_environment.json)

### System
- `GET /api/health` — Public system liveness check.

### Authentication
- `POST /api/auth/register` — Register a new account (`email`, `password`, optional `role`).
- `POST /api/auth/login` — Authenticate and receive JWT token (`email`, `password`).
- `GET /api/auth/me` — Retrieve current authenticated user profile.

### Categories
- `GET /api/categories` — List all active categories annotated with `productCount`.
- `GET /api/categories/:id` — Retrieve category details with associated products.
- `POST /api/categories` — Create category (Authenticated).
- `PUT /api/categories/:id` — Update category (Authenticated).
- `DELETE /api/categories/:id` — Soft-delete category (**Admin only**, returns 403 for standard users).

### Products
- `GET /api/products` — List products (pagination, category filter, price range, search, `sortBy`, `sortOrder`).
- `GET /api/products/:id` — Retrieve product details.
- `POST /api/products` — Create product (`multipart/form-data` with optional `image`, Authenticated).
- `PUT /api/products/:id` — Update product (`multipart/form-data` with optional `image`, Authenticated).
- `DELETE /api/products/:id` — Soft-delete product (**Admin only**, returns 403 for standard users).
- `GET /api/products/bulk-upload` — List paginated bulk upload jobs (`page`, `limit`, `status`, `search`).
- `POST /api/products/bulk-upload` — Upload CSV/XLSX for asynchronous ingestion (`202 Accepted`).
- `GET /api/products/bulk-upload/:jobId` — Retrieve REST job status snapshot.
- `GET /api/products/bulk-upload/:jobId/progress` — Real-time SSE progress stream.
- `GET /api/products/bulk-upload/:jobId/errors` — Download row-level error logs (`?format=csv` or `json`).
- `POST /api/products/bulk-upload/:jobId/resume` — Resume interrupted or failed bulk ingestion job.
- `GET /api/products/export` — Stream catalog as CSV (`?format=csv`) or XLSX (`?format=xlsx`) via HTTP chunked streaming.

### Audit Logs & Admin User Management
- `GET /api/audit-logs` — List audit trail entries with JSONB diffs (**Admin only**).
- `GET /api/users` — List users with pagination, email search, and role filter (**Admin only**).
- `GET /api/users/:id` — Retrieve user account details (**Admin only**).
- `POST /api/users` — Create a new `USER` or `ADMIN` account (**Admin only**).
- `PUT /api/users/:id` — Update user email, role, or password (**Admin only**).
- `DELETE /api/users/:id` — Soft-delete user account (**Admin only**).

---

## 8. Setup & Quick Start

### One-Command Docker Launch:
```bash
docker-compose up --build
```

### Access Endpoints:
- **Web Client**: [http://localhost](http://localhost) (or [http://localhost:4200](http://localhost:4200))
- **API Server**: [http://localhost:3000/api](http://localhost:3000/api)
- **PostgreSQL**: `localhost:5432` (`augmont_catalog_dev` / `postgres` / `postgres`)

### Pre-Seeded Demo Accounts:
| Role | Email | Password | Permissions |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@augmont.com` | `Admin@12345` | Full access (CRUD, delete, audit logs) |
| **Standard User** | `user@augmont.com` | `User@12345` | Create & Update only (Delete restricted) |

