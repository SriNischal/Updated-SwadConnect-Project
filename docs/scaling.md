# SwadConnect scaling foundation — Redis, PostGIS, cursor pages, WebSockets and tasks

This edition upgrades the existing connected PostgreSQL project. It does not replace the four React apps or their accounts, or guarantee capacity for 20 million registered or concurrent users.

## Upgrade your existing Windows installation (recommended)

1. Stop your old API, task/push workers and frontends. Back up the current `swadconnect` database (pgAdmin Backup or pg_dump) and retain the original `backend/.env` and `backend/data/swadconnect.handover.key` privately. Do not copy the SQLite file over PostgreSQL or run the SQLite importer again. Do not create another user/admin or seed a nonempty database.
2. Extract the new ZIP into a new directory. Copy the **working** old `backend/.env` into the new backend and, if using the generated handover key rather than an external key, copy the same key into new backend/data/. Never commit either file. This keeps existing delivery codes valid. If `SWAD_HANDOVER_KEY_FILE` points to an existing stable external file, leave it as configured.
3. Create a fresh venv and install requirements in the new backend:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

If your existing database login works, keep SWAD_DATABASE_URL unchanged. Migrations 003 and (optionally) 100 are additive. The role needs ownership of the existing app tables to create indexes and triggers. Do not grant superuser or broad permissions to fix this; ask the database administrator to transfer appropriate application object ownership or perform the migration. Run migration in a planned maintenance window on large tables; the new indexes are ordinary CREATE INDEX operations and can lock writes while building.

### Enable Redis (optional, recommended)

Install Docker Desktop (or run Redis Open Source inside WSL2). For the Windows Docker installation, start Docker and run this once:

```powershell
docker run -d --name swad-redis -p 127.0.0.1:6379:6379 redis:7-alpine redis-server --appendonly no --maxmemory 128mb --maxmemory-policy allkeys-lru
docker exec swad-redis redis-cli ping
```

Expect PONG. On subsequent launches `docker start swad-redis`. Docker is only for Redis here, not a replacement for your installed PostgreSQL server. Edit the new backend/.env file, adding:

```dotenv
SWAD_REDIS_URL=redis://127.0.0.1:6379/0
SWAD_CACHE_NAMESPACE=swadconnect-local
```

These are **file contents, not PowerShell commands**. To edit the file from PowerShell use `notepad .env`. Redis caches shareable catalogue pages and legacy public restaurant/dish data for up to 10 seconds, never user-specific state, payment data, sessions or personal locations. Exact coordinate requests bypass the cache. Values are capped at 512 KiB. Redis failure bypasses cache temporarily; a short, non-retrying timeout helps keep requests available. Browse data can be briefly stale; availability, stock, price and serviceability are revalidated directly in PostgreSQL at checkout. For production use a private Redis network, ACL, TLS, memory limits, monitoring and an environment-specific namespace; never expose unauthenticated Redis to the internet. Redis is disposable cache only; there is no Redis data migration.

### Enable PostGIS (optional but recommended for location search)

Open PostgreSQL Stack Builder, select your installed PostgreSQL instance and the matching PostGIS package under Spatial Extensions. Install it. Connect pgAdmin to the **existing swadconnect database** as the PostgreSQL database administrator (not the SwadConnect web admin) and run:

```sql
CREATE EXTENSION IF NOT EXISTS postgis;
SELECT PostGIS_Full_Version();
```

Use the standard extension schema (public, available through the application role search_path). In backend/.env set:

```dotenv
SWAD_POSTGIS_ENABLED=true
```

Startup validates extension presence and applies 100_postgis.sql to create an expression GiST geography index on approved restaurants. Lat/lng remain the existing validated JSON profile fields, so existing mapped restaurant profiles are automatically indexed; no location migration is needed. Nearby query uses ST_DWithin (meters) and ST_Distance with spherical distance, plus a stable distance/id ordering. Without PostGIS, SQL Haversine scanning the city still works; that fallback is not an index-backed geo solution. Restaurants must have valid coordinates to be included in the radial API. The existing UI's same-locality fallback for restaurants without coordinates and current checkout rules are unchanged. Distances are straight-line, not driving distances; Google Maps route integration remains separate.

### Start the API, worker and all four apps

In the backend PowerShell terminal:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open http://127.0.0.1:8000/health. Expect database=postgresql, redis=ok or disabled/unavailable, postgis=enabled or disabled, realtime=listening (fallback if the listener is unavailable). Open http://127.0.0.1:8000/docs.

Open **another PowerShell terminal in backend** and run the durable background process:

```powershell
.\.venv\Scripts\python.exe -m app.connected.task_worker
```

Open a **third terminal in the inner project root** (containing package.json):

```powershell
npm.cmd ci
npm.cmd run dev
```

Admin http://localhost:5181, Partner http://localhost:5182, Rider http://localhost:5183, Customer http://localhost:5184.

For local Docker-only development with the baseline PostgreSQL 16 image, `docker compose up --build` now also starts Redis and the worker. Keep PostGIS disabled with that base image. Your native Windows PostgreSQL installation should use the independent Redis container above, not the complete Compose stack, to avoid conflicting ports and accidentally using another database. The existing PostgreSQL volume is retained. Never run `docker compose down -v` with business data.

## API endpoints and pagination

All routes require bearer authentication and correct role. Swagger /docs: log in using POST /api/v1/auth/login, copy the access token only and click Authorize. These are new routes; existing endpoints stay compatible.

| GET path (under /api/v1) | Query parameters beyond limit and cursor |
|---|---|
| /customer/catalogue/page | city, q, lat + lng + city, optional radius_km |
| /customer/orders/page | status |
| /partner/orders/page | restaurant_id, status |
| /rider/deliveries/page | status (assigned and own declined requests; available requests still /rider/requests) |
| /admin/orders/page | status, q |
| /admin/customers/page | — |
| /admin/background-jobs | — (admin only, recent 25 jobs and counts) |

Default limit is 25, maximum 100. Response: `{"items":[...],"hasMore":true,"nextCursor":"123"}`. Pass nextCursor exactly as received, with identical filters, to get the next page. When nextCursor=null, stop. Cursor is an ID or distance-meter/ID pair, not a credential. Permissions are checked on every request. New inserts and edits may change a later page; refresh from the first page when filters change. Public discovery q matches restaurant/cuisine and in-stock enabled dish names; scheduled dish availability can change within a page. Server radius is capped at the configured delivery radius. Example:

```text
GET /api/v1/customer/catalogue/page?city=Vijayawada&lat=16.51&lng=80.64&radius_km=5&limit=10
GET /api/v1/admin/orders/page?status=placed&limit=25
```

Admin's Orders screen uses server-side search/status and next/previous cursors. Compatibility snapshots remain for other screens and for existing business actions. The new API makes it possible to migrate them individually without breaking features.

## WebSockets & live delivery

The shared client opens `/api/v1/events/ws` after login. First frame:
```json
{"type":"auth","role":"customer","token":"<existing access token>"}
```
No bearer token in URL. The server verifies session/role and browser Origin, then emits `ready`, `state_changed`, `tracking_changed`, `heartbeat` or `fallback`. Messages carry no orders, positions, sessions or personal data. On a committed order change, the associated customer, partner, assigned rider and admin accounts receive scoped signals; available-order signals target verified online riders in that city. Customer tracking hints trigger authorized tracking reads. Other relevant data changes signal the owning account; catalogue changes remain bounded by the cache TTL and reconciliation interval.

Postgres LISTEN/NOTIFY is the cross-process transport (one listener thread per API process); Redis is used for caching. The design intentionally avoids a second pub/sub bridge and keeps the worker queue durable in PostgreSQL. Notifications are best-effort hints, not durable events, and PostgreSQL remains the authority. Clients coalesce hints, reconnect with backoff, reconcile state roughly every 30 seconds while connected and fall back to roughly 5-second polling when disconnected; live tracking uses hints with polling fallback. WebSocket authentication is rechecked periodically. In production configure WSS, allowed origins, proxy upgrade headers, idle timeouts, connection limits and traffic protection. Existing Vite proxies now pass WebSockets. No provider credentials were added.

## Background tasks

The generic `background_jobs` table persists across process restarts. The worker schedules unique per-minute maintenance keys, claims rows with `FOR UPDATE SKIP LOCKED`, runs bounded housekeeping batches (expired sessions/devices and OTP challenges, old completed job records), and updates status using a lease token to fence stale workers. Retries use backoff, dead jobs are retained, and crash recovery reclaims expired leases. Tasks must be idempotent because delivery is at least once. This queue does not execute arbitrary user-submitted functions and never runs payment operations. The existing Firebase `app.connected.push_worker` remains separate and opt-in with actual provider credentials; see connected-integrations.md. The API and worker can be scaled independently, but the current maintenance queue is not yet a general-purpose high-volume asynchronous business workflow system.

## SQL verification (pgAdmin Query Tool, existing swadconnect database)

```sql
SELECT version, applied_at FROM swad_schema_migrations ORDER BY version;
SELECT indexname FROM pg_indexes WHERE schemaname=current_schema()
  AND indexname IN ('orders_customer_page','orders_restaurant_page','orders_rider_page','restaurants_city_page','restaurants_geo_gist');
SELECT status, count(*) FROM background_jobs GROUP BY status;
SELECT kind,status,attempts,created_at,finished_at FROM background_jobs ORDER BY id DESC LIMIT 10;
EXPLAIN (ANALYZE, BUFFERS) SELECT id FROM orders WHERE customer_id=1 ORDER BY id DESC LIMIT 25;
-- Only after enabling PostGIS:
SELECT PostGIS_Full_Version();
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM restaurants WHERE status='approved'
AND ST_DWithin(swad_rest_point(profile),ST_SetSRID(ST_MakePoint(80.64,16.51),4326)::geography,5000,false);
```

Small datasets can legitimately use sequential scans; use realistic volumes and ANALYZE before assessing query plans. Query permissions depend on your database login; do not grant data access to unrelated accounts.

## Tests and production priorities

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
# Use a separate test database, never business data. Set correct password/URL.
$env:SWAD_TEST_DATABASE_URL="postgresql://swad_app:YOUR_PASSWORD@127.0.0.1:5432/swadconnect_test"
$env:SWAD_TEST_REDIS_URL="redis://127.0.0.1:6379/0"
# Only if the test database also has the PostGIS extension installed:
$env:SWAD_TEST_POSTGIS="1"
.\.venv\Scripts\python.exe -m pytest -q
```

Use an expendable test database and test Redis instance. Tests isolate schemas and cache keys, never truncate your actual database. PostGIS and Redis tests are skipped explicitly if not configured. CI includes both optional services.

Remaining work before launch: convert every full-state list (especially global admin/customer catalogue snapshots) to bounded scoped reads, paginate menus/reviews, introduce event stream partitioning and admission controls for much larger fan-out, load-test peak concurrency/order/GPS patterns, implement cloud network/TLS/secrets, monitor p95 latency, DB locks and queue age, plan database backups/replicas/partitioning, connection pooling and indexing at realistic data sizes, exercise failure and disaster recovery, test provider sandbox and live configuration, and validate on real mobile devices. Twenty million users is not twenty million simultaneous sessions; benchmark against a capacity model based on peak concurrent users and requests/orders per second.

References: https://redis.io/docs/latest/install/install-redis/install-redis-on-windows/ ; https://www.postgis.net/documentation/getting_started/install_windows/ ; https://postgis.net/docs/ST_DWithin.html .
