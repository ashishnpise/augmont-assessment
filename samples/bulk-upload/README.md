# Bulk Upload Sample Datasets

Ready-to-upload CSV datasets tailored for the `POST /api/products/bulk-upload` endpoint and the Angular **Bulk Product Upload** screen (`/bulk-upload`).

## Schema Alignment

Headers match `BulkUploadWorker` (`backend/src/modules/bulk-upload/bulk-upload.worker.ts`):

- `Product Name` (required, non-empty, max 255 chars)
- `Category Name` (required, auto-resolved or created in `categories`)
- `Price` (required, numeric `>= 0`; supports optional `$` and `,` formatting)

Every clean dataset guarantees unique `(Product Name, Category Name)` pairs across all rows so PostgreSQL `ON CONFLICT (name, categoryId) DO UPDATE` commits every 1,000-row batch cleanly.

## Included Datasets

| File | Total Rows | Categories | 1,000-Row Batches | Purpose |
| :--- | ---: | ---: | ---: | :--- |
| `products_sample_100.csv` | 100 | 6 | 1 (partial) | Quick smoke upload & UI preview |
| `products_sample_mixed_validation.csv` | 1,200 | 8 | 2 | Mixed validation: 1,176 valid rows (including `$` / `,` formatted prices) + 24 deliberate invalid rows to exercise `failedRows` and `errorLog` |
| `products_sample_2500.csv` | 2,500 | 10 | 3 | Multi-batch ingestion & real-time SSE chunk progress events |
| `products_sample_10000.csv` | 10,000 | 12 | 10 | Mid-scale pagination, search, category filter, and streaming export |
| `products_sample_25000.csv` | 25,000 | 15 | 25 | High-volume ingestion & zero-RAM cursor export benchmarking |

## Generating Larger Custom Datasets

The zero-dependency generator script `generate-samples.mjs` can create larger custom datasets (for example 50,000, 100,000, or up to 500,000 rows within `MAX_FILE_SIZE_MB=50`):

```bash
# Regenerate all default sample files
node samples/bulk-upload/generate-samples.mjs

# Generate a custom 100,000-row dataset
node samples/bulk-upload/generate-samples.mjs 100000 products_sample_100000.csv
```
