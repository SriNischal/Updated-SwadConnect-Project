# SwadConnect — PostgreSQL edition

## What has changed?

All four React/Vite apps keep their current API paths, screen designs, roles and business workflow. The **active FastAPI database is now PostgreSQL, not SQLite**. PostgreSQL is free and open-source for local use and commercial deployment; compute, storage, backup and managed database hosting may cost money. See https://www.postgresql.org/about/licence/.

The backend uses Psycopg 3 and a bounded connection pool (default max 10 connections per API/worker process). Explicit SQL migrations are in `backend/app/connected/migrations`; the app applies each version once at startup. The older inactive ORM/Alembic draft is not used. All application writes use SERIALIZABLE transactions to protect order and stock invariants. Reads use repeatable-read read-only transactions. If a competing write makes a transaction unsafe, the request rolls back and returns HTTP 409; refresh/retry the same operation. Payments must be reconciled from the existing payment record rather than creating a second payment. No automatic repeat of external charges/refunds.

Primary numeric IDs use BIGINT generated identities, including orders starting at 7001. Epoch milliseconds use BIGINT. Case-insensitive normalized email lookup, foreign keys, unique active-rider constraints, quantity checks and targeted indexes are retained. JSON payloads remain text intentionally to preserve existing data contracts. There is no runtime SQLite fallback. SQLite is imported only by the offline migration command and fixture tests.

## 1. Windows local setup (free)

1. Install PostgreSQL using the official Windows download page: https://www.postgresql.org/download/windows/. PostgreSQL 16 was used in the integration tests. Choose a supported version, default port 5432, and remember the local PostgreSQL administrator password you set. Install pgAdmin/SQL Shell if offered.
2. Open the PostgreSQL **SQL Shell (psql)** using the postgres administrator account, or the pgAdmin Query Tool for the postgres database. Create a dedicated login role and empty database. In SQL Shell:

```sql
CREATE ROLE swad_app LOGIN;
\password swad_app
CREATE DATABASE swadconnect OWNER swad_app;
```

The psql `\password` command prompts for the database user's password. It is a psql command, not SQL; in pgAdmin use the Login/Group Roles UI to create `swad_app` with Login enabled and set its password. Run CREATE DATABASE separately (outside a transaction), or create the database using pgAdmin's Databases > Create > Database and select swad_app as owner. The app role does not need the postgres superuser privileges. This role is **not** the SwadConnect admin account.

3. Extract the project into a new directory. In the inner swadconnect/backend folder:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
notepad .env
```

Edit SWAD_DATABASE_URL. Example format (replace YOUR_PASSWORD; percent-encode reserved URL characters in the password):

```dotenv
SWAD_DATABASE_URL=postgresql://swad_app:YOUR_PASSWORD@127.0.0.1:5432/swadconnect
SWAD_DB_POOL_MAX=10
```

Alternatively use the libpq keyword example and PGPASSWORD in .env.example if you do not want to URL-encode the password. Do not paste credentials into chat or commit .env. Remote deployment requires TLS with validated server certificates, private connectivity, secrets management and separate appropriate roles.

4. **Fresh database**: create the admin account, privately setting the application password (not the database password):

```powershell
.\.venv\Scripts\python.exe -m app.connected.cli admin --email admin@swadconnect.com
```

If you have existing SQLite data, **skip the admin creation step** and follow section 2 first instead. Optional seed data works only when the database is empty.

5. Run the API:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

The current backend loads backend/.env automatically for all commands. Check http://127.0.0.1:8000/health — the database field shows postgresql. Swagger: http://127.0.0.1:8000/docs.

6. From the project root in another terminal:

```powershell
npm.cmd install
npm.cmd run dev
```

Admin 5181, partner 5182, rider 5183, customer 5184. Existing external integrations are still configured using backend/.env and browser Maps key. See [connected integrations](connected-integrations.md).

## 2. Keep your existing restaurant, account and order data

**Use a new, empty PostgreSQL target. Stop the old API and push worker first.** Back up the entire old backend/data directory, including the SQLite database, any WAL/SHM files and matching handover key. A stopped SQLite database should be copied as a consistent backup; if unsure, use SQLite's backup facility to make a consistent database copy. Do not remove or overwrite the old directory. Keep the original source path and secrets private.

If the old server was started using SWAD_DB_PATH, use that location instead. Original default: old-project/backend/data/swadconnect.sqlite3. The previous default handover key is beside it, swadconnect.handover.key. If you used SWAD_HANDOVER_SECRET, carry the same value into the new backend/.env. Never change the secret during active deliveries.

Run this in the new project's backend folder after configuring SWAD_DATABASE_URL (use the correct path on your PC):

```powershell
.\.venv\Scripts\python.exe -m app.connected.migrate_sqlite --sqlite "C:\OLD_PROJECT\backend\data\swadconnect.sqlite3"
```

If the original handover key is elsewhere, add `--source-key "C:\private\old.handover.key"`.

The offline importer:
- Reads supported legacy SwadConnect SQLite schema v3/v4 in read-only mode.
- Validates the known table layout, source integrity and foreign keys.
- Checks the original handover key against active orders and refuses a mismatched/missing required key.
- Creates an empty PostgreSQL schema, checks the destination is empty except default settings, locks target tables for the maintenance copy, and copies rows in foreign-key order via PostgreSQL COPY.
- Preserves passwords as existing hashes, IDs, timestamps, addresses/insertion order, favourites, payments, refund references, stock reservations, settings, orders, notifications and other legacy tables. Existing session records are preserved and continue subject to expiry.
- Verifies source/target row counts and resets generated identity sequences atomically above imported IDs.
- Commits only after checks pass. A failed copy leaves source read-only and rolls back the target import; initial schema bootstrapping may remain, and a valid copied local handover key may remain if an error occurs immediately at commit. It never deletes existing destination app records or overwrites a different local key.

After successful import, use your existing SwadConnect admin username and password. Don't create a new account unnecessarily. Check restaurant records, order history and payment status. Only cut over after validating with your own data. Keep the backup. To roll back before new PostgreSQL orders arrive, restart the old app with its original database. If new orders have been accepted in PostgreSQL, reconcile them before rollback; restoring old data alone would lose those changes.

## 3. Optional Docker Compose

Install a compatible Docker Engine/Compose. The root docker-compose.yml now uses the official postgres:16 image and a separate PostgreSQL volume. Copy the root .env.example to root .env and set POSTGRES_PASSWORD to your own random local password. Also copy backend/.env.example to backend/.env, leaving external integration settings blank unless needed. Then:

```powershell
docker compose up -d --build
docker compose exec api python -m app.connected.cli admin --email admin@swadconnect.com
```

This is for a new local database. For an import, start only postgres first via `docker compose up -d postgres`, run the offline importer from the host using the database URL and correct password (the destination is bound to localhost), then start the API. For the Docker API, ensure the original delivery secret or imported key is available inside the container's persistent handover volume before starting, especially for existing active orders. Windows local run/import is recommended for the simplest migration. Docker does not require a second PostgreSQL installer; Docker Desktop has its own licensing terms. Do not use docker compose down -v on a database with business data.

## 4. Verification

In a **separate expendable test database**, e.g. create swadconnect_test with owner swad_app. The tests create and drop randomly named schemas in the supplied test database; never set a production database. From backend:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:SWAD_TEST_DATABASE_URL = "postgresql://swad_app:YOUR_PASSWORD@localhost:5432/swadconnect_test"
.\.venv\Scripts\python.exe -m pytest -q
```

GitHub Actions includes a PostgreSQL service container and test database configuration.
The real isolated PostgreSQL 16 test suite covers registration/authorization, restaurant approval, menu, price quote, complete order lifecycle, competing rider acceptance and competing stock checkout, persistence, stock/coupon rules, simulated payment signature/capture/refund, OTP and notifications, tracking permissions, source-to-target migration, imported login and identity continuity, wrong-key rejection, nonempty target and read-only source. New test data only; no real payments/SMS taken. External APIs are still simulated in tests. The actual user's Windows database is not accessed by this release.

## 5. Scaling toward 20 million registered users

This migration is a foundation, not a proof of 20-million-user capacity. The current /state endpoints return role-scoped **whole snapshots** and the four web apps use WebSocket hints and periodic reconciliation (see [scaling guide](scaling.md)). At high user counts these are major read/serialization bottlenecks even on PostgreSQL. The database also stores many domain JSON documents as text. SERIALIZABLE conflict handling may need operation-specific locking and safe bounded retries to meet production latency goals.

Next improvements before commercial deployment:
- Paginated, incremental order/admin endpoints; server-side geo-filtered catalogue and indexes, PostGIS; Redis caching and live rider location ingestion.
- WebSockets/event subscriptions, queue-driven dispatch, durable worker/webhook inbox/outbox and reconciliation, distributed rate limiting.
- Connection budgeting, independently scalable API workers, managed/high-availability PostgreSQL with backups, tested restore, replicas as appropriate, observability.
- Measure actual concurrent users, delivery updates/sec, checkout transactions/sec and latency percentiles. Run load/soak/failover and correctness tests at target traffic. Add partitioning/archival where measurements justify.
- Retain one shared persistent handover key across replicas, securely stored. Do not mix the local auto-generated key from different API hosts. Secure deployment, merchant compliance, privacy and external-provider testing remain outstanding.

PostgreSQL is free software, not unlimited free infrastructure. No claims of actual 20M traffic or production uptime are made.
