# Enterprise Product & Category Management System

An enterprise-grade, high-performance Product and Category Management platform built with a **Node.js / Express / TypeScript** backend, **PostgreSQL 16** persistence layer, and a zoneless **Angular 21** frontend styled with **Tailwind CSS**.

The system is engineered for scale, featuring sequential UUIDv7 primary keys to prevent database index fragmentation, paranoid soft-deletes with atomic audit trails, high-throughput asynchronous bulk ingestion with real-time Server-Sent Events (SSE) tracking, and zero-RAM-buffering chunked export streaming.

> **Comprehensive Documentation**: Complete technical specifications, database schema diagrams, and API contracts are available in [DOCUMENTATION.md](file:///Users/ashish/Development/personal/augmont-assessment-backend/DOCUMENTATION.md).

---

## 📁 Repository Structure

Docker containerization files and project documentation are kept cleanly separated at the root level, leaving `backend/` and `frontend/` as pure application code:

```
augmont-assessment-backend/
├── config/                                  # Root environment configuration
│   ├── .env.example                         # Template environment variables
│   └── .env                                 # Active environment configuration
├── docker/                                  # Dedicated Docker configuration directory
│   ├── docker-compose.yml                   # Production multi-container orchestration
│   ├── docker-compose.dev.yml               # Development orchestration with live Hot Reload
│   ├── backend.Dockerfile                   # Production build for Express API
│   ├── backend.dev.Dockerfile               # Development build with ts-node-dev live reload
│   ├── frontend.Dockerfile                  # Production build with Nginx
│   ├── frontend.dev.Dockerfile              # Development build with Angular CLI HMR
│   └── nginx.conf                           # Nginx reverse proxy, gzip & unbuffered SSE
├── postman/                                 # Mandatory Postman Collection & Environment
│   ├── Augmont_Catalog_API.postman_collection.json
│   └── Augmont_Catalog_Local.postman_environment.json
├── samples/bulk-upload/                     # Ready-to-upload CSV sample datasets & generator
├── docker-compose.yml                       # Root convenience entrypoint
├── README.md                                # Setup, DB, run steps & API usage guide
├── DOCUMENTATION.md                         # Complete architectural & technical specification
├── backend/                                 # Node.js Express TypeScript API application
│   └── src/database/
│       ├── schema.sql                       # Standalone PostgreSQL DDL schema
│       ├── migrations/                      # Sequelize CLI migrations (000001-000005)
│       └── seeders/                         # Pre-seeded admin, user, categories & products
└── frontend/                                # Angular 21 (Zoneless Signals + Tailwind) client
```

---

## 🏛️ System Architecture & Key Innovations

```
                                      +------------------------------------+
                                      |          Web Browser               |
                                      |  (Angular 21 Zoneless Signals)     |
                                      +-----------------+------------------+
                                                        |
                                          HTTP / SSE    | Ports 80, 4200
                                                        v
                                      +------------------------------------+
                                      |           Nginx Reverse Proxy      |
                                      |     (gzip, SPA fallback, SSE)      |
                                      +-----------------+------------------+
                                                        |
                                    Internal Proxy Pass | Port 3000
                                                        v
+---------------------------------------------------------------------------------------------------+
| Node.js / Express Backend (TypeScript)                                                            |
|                                                                                                   |
|  +--------------------+  +--------------------+  +--------------------+  +--------------------+   |
|  |   Auth & RBAC      |  | Categories Module  |  |  Products Catalog  |  |   Audit Logging    |   |
|  |  (Argon2id + JWT)  |  |  (CRUD + Audits)   |  | (rxResource Query) |  |   (JSONB Diffs)    |   |
|  +--------------------+  +--------------------+  +--------------------+  +--------------------+   |
|                                                                                                   |
|  +--------------------------------------------+  +--------------------------------------------+   |
|  | Bulk Upload Engine (1,000-row chunks, SSE) |  | Chunked Streaming Export (pg-query-stream) |   |
|  +--------------------------------------------+  +--------------------------------------------+   |
+-------------------------------------------------+-------------------------------------------------+
                                                  |
                                                  | Sequelize Connection Pool
                                                  v
+---------------------------------------------------------------------------------------------------+
| PostgreSQL 16 (Relational Persistence)                                                            |
|                                                                                                   |
|  * Sequential UUIDv7 Keys (RFC 9562 - monotonic timestamp prefix, zero B-Tree page splits)       |
|  * Paranoid Soft Deletion (`deletedAt` timestamps across all core entities)                       |
|  * JSONB Pre/Post Mutation Diff Tracking (`audit_logs`)                                           |
+---------------------------------------------------------------------------------------------------+
```

### 1. Sequential UUIDv7 Primary Keys (RFC 9562)
Traditional random UUIDv4 identifiers cause severe B-Tree page splits and fragmented indexes under heavy insert workloads. This platform implements **UUIDv7**, embedding an epoch-millisecond timestamp in the high-order bits combined with cryptographically secure random bits. This ensures monotonic index locality, minimizing disk I/O while preserving distributed ID generation without centralized coordinate locks.

### 2. Paranoid Soft Deletion & Atomic Audit Logging
Entities (`User`, `Category`, `Product`) utilize Sequelize's paranoid mode (`deletedAt` timestamp). Deleting a record preserves data integrity and relational history while filtering it from active catalog queries. Every state mutation (Create, Update, Soft-Delete) automatically records an immutable snapshot in `audit_logs` storing the target entity, mutation type, executing user ID, and full JSONB `before` and `after` field-level diffs.

### 3. Role-Based Access Control (RBAC)
The platform enforces granular authorization through declarative middlewares:
* **Admin**: Unrestricted CRUD permissions across categories, products, bulk ingestion, streaming reports, and system audit logs.
* **Standard User**: Authorized to create and update categories and products. Attempted deletions are intercepted at the API gateway layer and strictly rejected with **HTTP 403 Forbidden**. In the client UI, delete action buttons are either hidden or visibly disabled with descriptive tooltips.

### 4. High-Performance Bulk Upload Engine
Uploading large datasets (CSV or XLSX) is processed asynchronously in a multi-core **`worker_threads` pool** without blocking the main Express HTTP/SSE event loop:
* **Immediate Ingestion**: The client receives an instantaneous `HTTP 202 Accepted` along with a tracking `jobId`.
* **Multi-Core Worker Thread Pool**: [`BulkUploadPool`](file:///Users/ashish/Development/personal/augmont-assessment-backend/backend/src/modules/bulk-upload/bulk-upload.pool.ts) dispatches jobs onto Node.js `worker_threads` (sized to `Math.min(8, Math.max(1, os.availableParallelism() - 1))`) so CPU-intensive CSV/XLSX parsing runs off the main event loop.
* **Chunked Atomic Transactions**: Files are ingested in batches of 1,000 rows wrapped in distinct database transactions.
* **Real-time SSE Telemetry**: Worker threads post progress events over `MessagePort` to the main thread's `bulkUploadEvents` emitter. Clients connected to `/api/products/bulk-upload/:jobId/progress` (`text/event-stream`) receive live percentages, processed row counts, and validation error tallies with built-in 25-second keepalive heartbeats.
* **Automatic Startup & Crash Recovery**: On server startup, [`recoverPendingJobs`](file:///Users/ashish/Development/personal/augmont-assessment-backend/backend/src/modules/bulk-upload/bulk-upload.service.ts) automatically dispatches any remaining `PENDING` or `PROCESSING` jobs back onto the `worker_threads` pool from their last committed row offset; `INTERRUPTED` or `FAILED` jobs can also be manually resumed via `/resume`.

### 5. Chunked Report Streaming (Zero-RAM Buffering)
Exporting the complete product catalog via `/api/products/export` (supporting `?format=csv` and `?format=xlsx`) bypasses in-memory array accumulation. Leveraging `pg-query-stream`, database rows are read through a low-overhead PostgreSQL cursor stream and piped directly through `fast-csv` (for CSV) or a streaming OpenXML DEFLATE ZIP writer (`StreamingXlsxWriter` for XLSX) into the HTTP response using `Transfer-Encoding: chunked`. This guarantees minimal constant RAM usage regardless of whether exporting 1,000 or 1,000,000 records.

### 6. Angular 21 Zoneless Frontend
The user interface is built on Angular 21 utilizing modern zoneless architecture (`provideZonelessChangeDetection()`):
* **Zero `zone.js` Runtime Overhead**: State propagation runs entirely on fine-grained Signals and explicit scheduling.
* **Declarative Catalog Fetching (`rxResource`)**: Search queries, category filters, and price ordering seamlessly feed into an Angular `rxResource`, automatically coordinating debouncing, cache invalidation, and request cancellation.
* **Tailwind CSS Design System**: A responsive UI complete with modal dialogs, status badges, drag-and-drop dropzones, and real-time progress bars.

---

## 📋 Prerequisites

Before starting, ensure the following software is installed on your workstation:
* **Docker Engine** (v24.0+) & **Docker Compose** (v2.20+)
* *Or for manual bare-metal development*:
  * **Node.js** 20.x or higher
  * **npm** 10.x or higher
  * **PostgreSQL** 16.x

---

## 🚀 Quick Start (One-Step Docker Launch)

The entire full-stack environment—including PostgreSQL database, Express API server, and Angular/Nginx client—can be spun up with a single command:

```bash
docker-compose up --build
```

### Accessing the Applications
* **Frontend Application**: [http://localhost](http://localhost) (or [http://localhost:4200](http://localhost:4200))
* **Backend API Base**: [http://localhost:3000/api](http://localhost:3000/api)
* **Backend Health Check**: [http://localhost:3000/api/health](http://localhost:3000/api/health)
* **PostgreSQL Database**: `localhost:5432` (`augmont_catalog_dev`)

To run the stack in detached background mode:
```bash
docker-compose up -d --build
```

To stop and remove all containers, networks, and persistent volumes:
```bash
docker-compose down -v
```

### ⚡ Development Mode with Hot Reload (Docker)

If you are developing inside Docker and want live hot reloading for both Angular and the Express backend:

```bash
docker-compose -f docker/docker-compose.dev.yml up --build
```

* **Frontend**: Runs Angular CLI dev server (`ng serve`) on [http://localhost:4200](http://localhost:4200) with full Hot Module Replacement (HMR) and polling file watch.
* **Backend**: Runs `ts-node-dev` on [http://localhost:3000/api](http://localhost:3000/api) with automatic server restart upon saving TypeScript files.
* **Live Mounts**: Host folders `./frontend/src` and `./backend/src` are volume-mounted directly into the containers. Any edits made on your workstation update instantly.

---

## 👥 Pre-Seeded User Accounts

The database migrations and seeders execute automatically on container startup. You can authenticate immediately using either of the pre-configured accounts:

| Role | Email | Password | Permissions & UI Behavior |
| :--- | :--- | :--- | :--- |
| **Admin** | `admin@augmont.com` | `Admin@12345` | **Full Administrative Privileges**<br>• Create, Read, Update, Delete Categories & Products<br>• Bulk Data Ingestion & Job Resumption<br>• Streaming Report Export (CSV/XLSX)<br>• Access & Review System Audit Logs |
| **Standard User** | `user@augmont.com` | `User@12345` | **Standard Creator / Editor**<br>• Create & Update Categories & Products<br>• Bulk Data Ingestion<br>• Streaming Report Export<br>• ⛔ **Delete Restricted**: Delete buttons in UI are hidden or disabled; direct API calls return `HTTP 403 Forbidden` |

> 💡 **Quick Login Tip**: The Login screen includes convenient **"Demo Admin"** and **"Demo User"** quick-fill buttons for instant authentication testing.

---

## 📚 Complete API Reference & Usage Instructions

All protected endpoints require an `Authorization: Bearer <JWT_TOKEN>` header (or `?token=<JWT_TOKEN>` query parameter for native `EventSource` SSE connections), obtained from `POST /api/auth/login` or `POST /api/auth/register`.

| # | HTTP Method | Endpoint Path | Access / RBAC | Description |
| :---: | :--- | :--- | :--- | :--- |
| **1** | `GET` | `/api/health` | Public | System liveness probe returning status and server timestamp. |
| **2** | `POST` | `/api/auth/register` | Public | Registers a new user account (`email`, `password`, optional `role`) with Argon2id hashing. |
| **3** | `POST` | `/api/auth/login` | Public | Validates credentials and returns JWT bearer token (`accessToken`) and user profile. |
| **4** | `GET` | `/api/auth/me` | Authenticated | Fetches profile and current role of the authenticated token owner. |
| **5** | `GET` | `/api/categories` | Public / Optional | Lists active categories with live `productCount`; supports optional `page`, `limit`, `search`, `sortBy`, `sortOrder` (returns all if unpaginated). |
| **6** | `GET` | `/api/categories/:id` | Public / Optional | Fetches single category details and products by UUIDv7 ID. |
| **7** | `POST` | `/api/categories` | Admin, User | Creates a new category (`{ "name": "..." }`) and records an audit log entry. |
| **8** | `PUT` | `/api/categories/:id` | Admin, User | Updates category attributes and records mutation diffs. |
| **9** | `DELETE` | `/api/categories/:id` | **Admin Only** | Paranoid soft deletes a category and its products. Returns `HTTP 403` for Standard Users. |
| **10** | `GET` | `/api/products` | Public / Optional | Paginated catalog search supporting `page`, `limit`, `search`, `categoryId`, `minPrice`, `maxPrice`, `sortBy=price\|name\|createdAt\|updatedAt\|category`, `sortOrder=ASC\|DESC`. |
| **11** | `GET` | `/api/products/:id` | Public / Optional | Fetches single product details including category, creator, and updater metadata. |
| **12** | `POST` | `/api/products` | Admin, User | Creates a new product (`multipart/form-data` with `name`, `price`, `categoryId`, optional `image` file). |
| **13** | `PUT` | `/api/products/:id` | Admin, User | Updates product details with optional image replacement and audit diff. |
| **14** | `DELETE` | `/api/products/:id` | **Admin Only** | Paranoid soft deletes a product. Returns `HTTP 403` for Standard Users. |
| **15** | `GET` | `/api/products/bulk-upload` | Authenticated | Lists bulk upload jobs with `page`, `limit`, `status`, and `search` filters. |
| **16** | `POST` | `/api/products/bulk-upload` | Admin, User | Multipart upload (`file` field) of `.csv` or `.xlsx` dataset; returns `202 Accepted` with `jobId`. |
| **17** | `GET` | `/api/products/bulk-upload/:jobId/progress` | Authenticated | Server-Sent Events (SSE) stream broadcasting live `progress` and `complete` events. |
| **18** | `GET` | `/api/products/bulk-upload/:jobId` | Authenticated | REST status snapshot of an ingestion job (`PENDING`, `PROCESSING`, `COMPLETED`, `INTERRUPTED`, `FAILED`). |
| **19** | `GET` | `/api/products/bulk-upload/:jobId/errors` | Authenticated | Downloads row-level validation/processing error logs (`?format=csv` or `?format=json`). |
| **20** | `POST` | `/api/products/bulk-upload/:jobId/resume` | Admin, User | Resumes an `INTERRUPTED` or `FAILED` bulk upload job from the last committed row offset. |
| **21** | `GET` | `/api/products/export` | Authenticated | HTTP chunked streaming download of catalog products (`?format=csv` or `?format=xlsx`). |
| **22** | `GET` | `/api/audit-logs` | **Admin Only** | Paginated audit trail (`page`, `limit`, `entityName`, `entityId`, `action`) with JSONB diffs. Returns `HTTP 403` for Standard Users. |
| **23** | `GET` | `/api/users` | **Admin Only** | Paginated list of users (`page`, `limit`, `search`, `role`) excluding password hashes. |
| **24** | `GET` | `/api/users/:id` | **Admin Only** | Fetches a single user account by UUIDv7 ID. |
| **25** | `POST` | `/api/users` | **Admin Only** | Creates a new `USER` or `ADMIN` account with Argon2id password hashing and audit log. |
| **26** | `PUT` | `/api/users/:id` | **Admin Only** | Updates user email, role (`USER`/`ADMIN`), or password (prevents self-demotion). |
| **27** | `DELETE` | `/api/users/:id` | **Admin Only** | Paranoid soft-deletes a user account (prevents self-deletion). |

### 📮 Postman Collection (Included)
A complete Postman Collection (v2.1) and Local Environment covering all 22 API endpoints—including pre-configured test scripts that automatically capture JWT tokens (`token`, `adminToken`, `userToken`), `categoryId`, `productId`, and `jobId`, plus RBAC `403 Forbidden` verification requests—are attached in [`postman/`](file:///Users/ashish/Development/personal/augmont-assessment-backend/postman):
* **Collection**: [Augmont_Catalog_API.postman_collection.json](file:///Users/ashish/Development/personal/augmont-assessment-backend/postman/Augmont_Catalog_API.postman_collection.json)
* **Environment**: [Augmont_Catalog_Local.postman_environment.json](file:///Users/ashish/Development/personal/augmont-assessment-backend/postman/Augmont_Catalog_Local.postman_environment.json)

**Usage in Postman:**
1. Open Postman → **Import** → select both files from `postman/`.
2. Select the **Augmont Catalog - Local Development** environment (`baseUrl` = `http://localhost:3000/api`).
3. Run **Authentication → Login (Admin)** (and optionally **Login (Standard User)** for RBAC 403 checks).
4. Execute any endpoint across **Categories**, **Products**, **Bulk Upload & Job Tracking** (sample files in `samples/bulk-upload/`), **Reports & Streaming Export**, and **Audit Logs**.

### Quick cURL Usage Examples
```bash
# 1. Authenticate as Admin and capture JWT
TOKEN=$(curl -s -X POST http://localhost:3000/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@augmont.com","password":"Admin@12345"}' | node -pe "JSON.parse(require('fs').readFileSync(0,'utf8')).accessToken")

# 2. Query paginated products sorted by price ascending
curl -s "http://localhost:3000/api/products?page=1&limit=10&sortBy=price&sortOrder=ASC" \
  -H "Authorization: Bearer $TOKEN"

# 3. Upload a bulk CSV dataset (returns 202 Accepted with jobId)
curl -s -X POST http://localhost:3000/api/products/bulk-upload \
  -H "Authorization: Bearer $TOKEN" \
  -F "file=@samples/bulk-upload/products_sample_100.csv"

# 4. Stream catalog export (CSV or XLSX)
curl -L -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/products/export?format=csv" -o catalog_report.csv
curl -L -H "Authorization: Bearer $TOKEN" "http://localhost:3000/api/products/export?format=xlsx" -o catalog_report.xlsx
```

---

## 🖥️ Frontend Navigation & Feature Walkthrough

The Angular 21 client features an intuitive, modern interface structured as follows:

### 1. Authentication & Role Switcher
* Visit `/login` (public self-registration is disabled in the UI; new User/Admin accounts are provisioned by an Administrator from `/users`).
* Use the one-click **"Admin User"** or **"Standard User"** quick-fill buttons to auto-populate credentials and log in.
* Notice the active user pill displayed in the navigation bar indicating your current role (`ADMIN` or `USER`).

### 2. Product Catalog (`/products`)
* **Search, Category Filter & Price Sort**: Search products or category names, filter by category dropdown, adjust page size (`10`/`20`/`50`/`100`), jump to page, and toggle price sorting (`ASC` / `DESC`).
* **UUIDv7 Inspection**: Click any product row to open the Product Detail modal showing its RFC 9562 UUIDv7 identifier, creator/updater audit trail, and role-aware actions.
* **Role-Aware Actions**:
  * Logged in as **Admin**: Both **Edit** and **Delete** buttons are visible and active. Clicking Delete prompts a confirmation modal and soft deletes the product.
  * Logged in as **Standard User**: Delete actions are hidden in the UI, and direct `DELETE` API calls return `HTTP 403 Forbidden`.
* **Product Modals**: Click **"Add Product"** to open the modal supporting name, category, price, and image file upload.

### 3. Category Management (`/categories`)
* Displays a server-side paginated table of product categories with live item counts (`productCount`), email-style search, sorting (`createdAt`, `name`), and `Items Per Page` controls.
* Provides category creation and inline editing modals.
* Standard users can create and edit categories, while delete operations are strictly protected for Admins.

### 4. Bulk Upload Center (`/bulk-upload`)
* **Drag-and-Drop Dropzone**: Drag or select a `.csv` or `.xlsx` product inventory file (ready-to-use sample CSVs from 100 to 25,000 rows are included in [samples/bulk-upload/](file:///Users/ashish/Development/personal/augmont-assessment-backend/samples/bulk-upload)).
* **Real-time SSE Progress Bar**: Upon submitting, an active SSE stream displays:
  * Percentage complete and animated progress bar.
  * Counter showing `Imported Rows`, `Failed / Skipped Rows`, and `Total Rows in File`.
  * Real-time error breakdown table with downloadable CSV/JSON error reports.
* **Upload History & Resume**: Browse paginated job history with search and status filters; if a job is interrupted or fails, click **"Resume"** to continue from the last committed offset.

### 5. Report Export Center (`/reports`)
* Trigger zero-RAM streaming catalog exports in either **CSV** or **Excel (XLSX)** formats.
* Streams directly from PostgreSQL database cursors to your browser's download manager.

### 6. Admin User Management (`/users` — Admin Only)
* Accessible only when signed in as an `ADMIN` (protected by `adminGuard` on frontend and `requireAdmin` on backend).
* Search accounts by email, filter by role (`ADMIN` / `USER`), and create, edit, or soft-delete Standard User and Administrator accounts.

---

## 🛠️ Manual Local Development Setup

If you prefer to run services outside of Docker for active development, follow these steps:

### 1. Start PostgreSQL & Setup Database Schema
Ensure PostgreSQL 16 is running locally on port `5432`. Create the target database:
```sql
CREATE DATABASE augmont_catalog_dev;
```

You can initialize the relational schema either via Sequelize CLI migrations (recommended, run in step 2 below) or directly using the standalone SQL DDL file at [`backend/src/database/schema.sql`](file:///Users/ashish/Development/personal/augmont-assessment-backend/backend/src/database/schema.sql):
```bash
# Optional standalone DDL import (alternative to Sequelize migrations)
psql -U postgres -d augmont_catalog_dev -f backend/src/database/schema.sql
```
* **Migrations directory**: [`backend/src/database/migrations/`](file:///Users/ashish/Development/personal/augmont-assessment-backend/backend/src/database/migrations) (5 versioned DDL scripts for `users`, `categories`, `products`, `bulk_upload_jobs`, `audit_logs`)
* **Seeders directory**: [`backend/src/database/seeders/`](file:///Users/ashish/Development/personal/augmont-assessment-backend/backend/src/database/seeders) (demo Admin, Standard User, categories, and products)

### 2. Configure and Run the Backend

```bash
# 1. Ensure your local environment file is created in root config/
cp config/.env.example config/.env

# 2. Adjust database credentials in config/.env if different from defaults
# DB_HOST=127.0.0.1
# DB_PORT=5432
# DB_USER=postgres
# DB_PASSWORD=postgres
# DB_NAME=augmont_catalog_dev

cd backend

# 3. Install backend dependencies
npm install

# 4. Run database migrations
npm run migrate

# 5. Run database seeders (creates demo admin, user, categories, products)
npm run seed

# 6. Start the development server with hot reload
npm run dev
```
The backend API is now running at `http://localhost:3000/api`.

### 3. Configure and Run the Frontend

```bash
cd ../frontend

# 1. Install frontend dependencies
npm install

# 2. Start the Angular development server
npm start
```
The Angular development client is now accessible at `http://localhost:4200`.

---

## ⚙️ Environment Variables Reference

### Backend Service (`config/.env`)

| Variable | Default Value | Description |
| :--- | :--- | :--- |
| `PORT` | `3000` | Port on which the Express server listens. |
| `NODE_ENV` | `development` | Runtime environment (`development`, `production`, `test`). |
| `DB_HOST` | `127.0.0.1` | PostgreSQL database hostname (use `postgres` in Docker). |
| `DB_PORT` | `5432` | PostgreSQL database connection port. |
| `DB_USER` | `postgres` | Database username. |
| `DB_PASSWORD` | `postgres` | Database password. |
| `DB_NAME` | `augmont_catalog_dev` | Database name. |
| `JWT_SECRET` | *Pre-configured key* | Cryptographic secret key used to sign and verify JWT tokens. |
| `JWT_EXPIRES_IN`| `24h` | Validity duration of issued JWT authentication tokens. |
| `UPLOAD_DIR` | `uploads` | Local directory for uploaded product images and bulk files. |
| `MAX_FILE_SIZE_MB`| `50` | Maximum allowable file size for bulk ingestion uploads in MB. |

### Frontend Client (`frontend/src/environments/`)

| Variable | Environment | Value | Description |
| :--- | :--- | :--- | :--- |
| `apiUrl` | Development (`environment.ts`) | `http://localhost:3000/api` | Direct backend API URL for local Angular CLI serving. |
| `apiUrl` | Production (`environment.prod.ts`) | `/api` | Relative API path reverse-proxied by Nginx in Docker. |

---

## 🔒 Security Best Practices Implemented

* **Password Hashing**: State-of-the-art **Argon2id** password hashing (`timeCost: 3`, `memoryCost: 65536`) resistant to GPU-based attacks.
* **Strict Payload Validation**: Every incoming request payload is validated against strict **Zod schemas** (`validateRequest` middleware) before reaching business logic controllers.
* **Parametric SQL**: All database operations use Sequelize parameterized queries and sanitization, mitigating SQL injection vectors.
* **Static Asset Sanitization**: Multer filters strictly validate file extensions and MIME types (`image/jpeg`, `image/png`, `image/webp`, `image/gif` for products; `csv`, `xlsx` for bulk uploads).
* **Least Privilege RBAC**: State-modifying deletion endpoints default to denying non-admin callers (`HTTP 403`).

---

## 📄 License
This assessment project is proprietary and confidential. Created for technical evaluation purposes.
