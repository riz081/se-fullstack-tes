# StockFlow

A full-stack inventory and sales order application built as a technical assessment.

## Features

- Product creation, editing, search, filtering, and pagination.
- Stock adjustments with movement history.
- Sales order creation with server-side pricing.
- Order details and cancellation with stock restoration.
- Validation and inline error messages.

## Tech stack

- Backend: Go, Chi, pgx.
- Database: PostgreSQL 16.
- Migrations: golang-migrate.
- Frontend: React, TypeScript, Vite.
- Routing and server state: React Router and TanStack Query.
- Tests: Go testing, Vitest.

## Prerequisites

- Go 1.26.2 or a compatible newer version.
- Node.js 24 LTS and npm.
- Docker with Docker Compose v2.
- Git.
- A C compiler/toolchain for Go race detection.

Default local ports:

| Service | Port |
| --- | --- |
| PostgreSQL, host | 5444 |
| PostgreSQL, Docker network | 5432 |
| Backend | 8080 |
| Frontend | 5173 |

## Run locally

### 1. Clone the repository

```bash
git clone https://github.com/riz081/se-fullstack-tes.git
cd se-fullstack-tes
```

### 2. Start PostgreSQL and apply migrations

Run from the repository root:

```bash
docker compose up -d --wait db
docker compose run --rm migrate
```

Migrations create the schema and seed sample products and orders.

### 3. Start the backend

In a separate terminal, from the repository root:

```bash
cd backend
go mod download
export DATABASE_URL='postgres://stockflow:stockflow@localhost:5444/stockflow?sslmode=disable'
export PORT=8080
go run ./cmd/api
```

Check the backend:

```bash
curl -i http://localhost:8080/health
```

Expected response: HTTP 200 with `{"status":"ok"}`.

The health endpoint confirms HTTP server availability; it is not a database readiness probe.

### 4. Start the frontend

In another terminal, from the repository root:

```bash
cd frontend
npm ci
npm run dev -- --port 5173 --strictPort
```

Open http://localhost:5173.

Vite forwards `/api` requests to `http://localhost:8080`.

## Environment variables

| Variable | Required | Default | Purpose |
| --- | --- | --- | --- |
| DATABASE_URL | Backend: yes | None | PostgreSQL connection string |
| PORT | No | 8080 | Backend HTTP port |
| TEST_DATABASE_URL | Integration tests: yes | None | Test database connection string |

The backend reads environment variables directly. It does not automatically load `.env` files.

No frontend environment variable is currently required. The development API proxy is configured in `frontend/vite.config.ts`.

If the backend port changes, update the Vite proxy target accordingly.

Docker Compose defines local development database credentials. These are not production credentials.

## Database reset

**Warning: this deletes the project's Docker database volume, including all application and test data.**

Stop the backend before resetting.

From the repository root:

```bash
docker compose down -v
docker compose up -d --wait db
docker compose run --rm migrate
```

Restart the backend afterward. Recreate the test database if needed.

## API examples

Run these against the backend after setup:

```bash
export API='http://localhost:8080'
```

### List and search products

```bash
curl -i "$API/api/products?page=1&limit=10"
curl -i "$API/api/products?search=SKU-001&page=1&limit=10"
```

### Create a product

```bash
curl -i -X POST "$API/api/products" \
  -H 'Content-Type: application/json' \
  -d '{
    "sku": "DEMO-001",
    "name": "Demo Product",
    "price": 25000,
    "is_active": true
  }'
```

Copy the returned product ID into this variable, replacing `123`:

```bash
export PRODUCT_ID=123
```

### Edit a product

Keep the original SKU:

```bash
curl -i -X PUT "$API/api/products/$PRODUCT_ID" \
  -H 'Content-Type: application/json' \
  -d '{
    "sku": "DEMO-001",
    "name": "Updated Demo Product",
    "price": 30000,
    "is_active": true
  }'
```

### Adjust stock

```bash
curl -i -X POST "$API/api/products/$PRODUCT_ID/stock" \
  -H 'Content-Type: application/json' \
  -d '{"type":"in","qty":10,"note":"Initial stock"}'
```

### View movement history

```bash
curl -i "$API/api/products/$PRODUCT_ID/movements"
```

### Create an order

```bash
curl -i -X POST "$API/api/orders" \
  -H 'Content-Type: application/json' \
  -d '{
    "customer": "Demo Customer",
    "items": [{"sku":"DEMO-001","qty":2}]
  }'
```

Copy the returned order ID into this variable, replacing `123`:

```bash
export ORDER_ID=123
```

The server calculates prices and total. For this example, total is 60000.

### Read and cancel an order

```bash
curl -i "$API/api/orders/$ORDER_ID"
curl -i -X POST "$API/api/orders/$ORDER_ID/cancel"
```

Cancellation restores stock. A second cancellation returns HTTP 409 with `ORDER_ALREADY_CANCELLED`:

```bash
curl -i -X POST "$API/api/orders/$ORDER_ID/cancel"
```

### Delete a product

```bash
curl -i -X DELETE "$API/api/products/$PRODUCT_ID"
```

For the example above, deletion returns HTTP 409 with `PRODUCT_HAS_HISTORY`.

Products without movement history can be deleted and return HTTP 204.

## Tests and checks

### Prepare the test database

Run once after creating or resetting the Docker database volume, from the repository root:

```bash
docker compose exec -T db createdb -U stockflow stockflow_test
docker compose run --rm migrate \
  -path=/migrations \
  -database='postgres://stockflow:stockflow@db:5432/stockflow_test?sslmode=disable' \
  up
```

If `stockflow_test` already exists, skip `createdb` and run migrations.

### Backend

From the repository root:

```bash
cd backend
export TEST_DATABASE_URL='postgres://stockflow:stockflow@localhost:5444/stockflow_test?sslmode=disable'
go test -count=1 -v ./...
go test -race -count=1 -v ./...
```

Integration tests are skipped if `TEST_DATABASE_URL` is unset.

Existing backend tests cover successful stock adjustments and order creation, plus insufficient-stock rollback scenarios.

The race detector checks Go memory races. It does not independently prove database concurrency correctness.

### Frontend

From the repository root:

```bash
cd frontend
npm ci
npm run build
npm run lint
npm test
```

## Design decisions

- Prices are stored as integer IDR values.
- Order unit prices are snapshots of server-side product prices at creation.
- Order totals come from the backend.
- Stock changes create movement records.
- Products with movement history cannot be deleted.
- SKU editing is disabled in the frontend to preserve product references.
- The current backend still accepts SKU in update requests; API-level immutability is a future improvement.
- Order quantities remain strings in form state and are converted before validation.
- TanStack Query invalidation refreshes affected product and order data.
- The product UI fetches all API pages before applying client-side filtering and pagination.
- Error messages are displayed inline.

## Concurrency and transaction strategy

Stock adjustments, order creation, and cancellation use PostgreSQL transactions.

### Stock adjustments

The product row is locked with `SELECT ... FOR UPDATE`.

Stock validation, stock updates, and movement insertion happen in one transaction. Failed operations roll back.

### Order creation

Product rows are locked in ascending SKU order.

The server validates availability and calculates prices while holding those locks. Order creation, order items, stock deductions, and movement records commit together.

Consistent product lock ordering reduces deadlock risk.

### Cancellation

The order row is locked first. An already-cancelled order is rejected.

Related products are then locked in ascending SKU order. Stock restoration, movement records, and status updates happen in one transaction.

Concurrent cancellation requests for the same order are serialized by the order lock, preventing double restoration.

## Known limitations and possible improvements

- No authentication or authorization.
- No order listing page.
- Fetching all products is suitable for this assessment but should be replaced with server-side filtering and pagination for larger datasets.
- SKU immutability is currently enforced by the UI, not a dedicated backend rule.
- Inactive products are not currently rejected by the order creation backend.
- Order creation has no idempotency key for retry deduplication.
- No dedicated automated tests for concurrent order placement or cancellation yet.
- Frontend unit tests focus on validation; browser coverage is a small smoke test.
- Production deployment requires static frontend hosting, SPA fallback, and API routing.
- Bonus features are outside the submission scope.

## Time spent

Approximately 5 hours of focused work, excluding breaks and sleep.