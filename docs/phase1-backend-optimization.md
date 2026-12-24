# SwadConnect — Phase 1 backend optimization: implementation and upgrade report

**Version:** 24 December 2026 · Development release
**Baseline:** Automatic Dish Photos project (all four React/Vite apps + shared FastAPI/PostgreSQL).
**Scope:** the API performance/scaling workstream of Phase 1. This is not a declaration that all core pilot engineering or production readiness gates are complete.

## 1. Delivered changes

| Workstream | Implementation | Status |
|---|---|---|
| Focused APIs | Role- and screen-scoped reads; compatible legacy paths retained | Implemented for main screens |
| Pagination | Cursor pages, default 25 and maximum 100, server-side status/search filters; previous/next UI | Implemented for listed management and history screens |
| Query optimization | 14 additive PostgreSQL indexes; SQL aggregation and batched projections | Implemented; large-data EXPLAIN/load tests pending |
| Redis | Shared public city/catalogue cache, generation keys, commit-trigger invalidation; bounded local fallback for rate limits | Implemented and Redis integration tested |
| Realtime | Coalesced hints, jittered reconnection, bounded per-process/user sockets, fallback refresh | Implemented |
| Background tasks | Reuse existing leased PostgreSQL worker; admin-only dead maintenance job retry, audit entry | Implemented; expanded job types pending |
| Admission control | Configurable per-IP and per-user read/write limits, HTTP 429 and Retry-After, correlation IDs | Implemented; production tuning pending |
| PostGIS | Existing optional geography index/discovery foundation retained | Not verified in this run |
| Production capacity | A future measured workload and infrastructure plan | Not verified |

The previous full snapshots are not removed; they are still available to older clients and used for certain report/finance/tool screens. PostgreSQL remains the source of truth. The app continues to use existing authentication, transaction rules and payment/stock checks.

## 2. Screen changes

| Application | Now uses focused data and/or pagination |
|---|---|
| Admin | Dashboard SQL KPIs and chart; customers, restaurants, riders, orders, support; rider search in assignment dialog; settings read |
| Partner | Overview SQL metrics and four live orders; menu with photos and stock filters; orders, review pages; profile, offers, ads, staff and help reads |
| Rider | Home/current deliveries; history status/search/pages; weekly earnings summary and history; bounded request list (50); profile, incentives, help |
| Customer | Home/search selected-city catalogue and active orders; paged order history; exact owned order details; selected restaurant/cart detail data; account/favourites |

Menu images, illustrative photo labels, saved addresses, favourites, CSV import, existing branding and connected mode are preserved in code. The page UI uses the existing design components instead of a new visual system. Filter changes reset the cursor; and requests superseded by a change of search, route or account are ignored or aborted.

### API response size comparison

Measured locally against a fresh UTF-8 PostgreSQL test database: 54 orders, 57 dishes, 30 tickets, 28 reviews, two restaurants, synthetic users. All compared endpoints returned HTTP 200. Values are uncompressed response-body bytes. The new value is focused view + one page (two sequential responses), not the entire dataset.

| Screen | Legacy state | Focused + page | Reduction |
|---|---:|---:|---:|
| Admin orders | 24,230 | 4,851 | 80.0% |
| Partner menu | 26,247 | 5,945 | 77.4% |
| Rider deliveries | 13,425 | 6,610 | 50.8% |
| Customer orders | 42,470 | 15,705 | 63.0% |

These are illustrative payload measurements, not latency, throughput, network compression or production capacity benchmarks. Aggregate counts still perform SQL work on the full matching scope. The old response included data unrelated to the view.

## 3. API contract

Base: `http://127.0.0.1:8000/api/v1`. Sign in using the appropriate role and keep the bearer token private. Interactive testing: `http://127.0.0.1:8000/docs`.

| Method | Path | Purpose |
|---|---|---|
| GET | /{role}/view?path=/orders | Focused state; partner optional restaurant_id; customer optional city/cart_restaurant |
| GET | /admin/orders/page | Order search/status |
| GET | /admin/customers/page | Customer search/active or blocked |
| GET | /admin/restaurants/page | Restaurant search/status |
| GET | /admin/riders/page | Rider search/KYC; optional order_id for assignment candidates |
| GET | /admin/tickets/page | Support status/search |
| GET | /partner/menu/page | Menu name/description/section/stock filter |
| GET | /partner/orders/page | Status group, order search, customer, rolling day/week |
| GET | /partner/reviews/page | Star rating or unreplied |
| GET | /rider/deliveries/page | History group and search |
| GET | /customer/orders/page | Own history group/status |
| GET | /customer/catalogue/page | Existing paged discovery API, cached public queries |
| GET | /admin/background-jobs | Existing worker counts and latest 25 jobs |
| POST | /admin/background-jobs/{job_id}/retry | Requeue dead maintenance job only (admin) |

Use the returned opaque `nextCursor` with the same filters for the next page. Example response shape:

```json
{"items":[],"hasMore":false,"nextCursor":null,"counts":{"all":0}}
```

For management/history screens, counts represent the entire authorized data/status scope, not the current page or text search. A filter change starts at page 1. Interactive pagination does not promise a point-in-time snapshot across commits.

New UI commands send `{"args":[...],"restaurant_id":null,"return_state":false}`. Response contains result, optional restaurant selection and null state. The client separately fetches the focused view. A committed mutation is not automatically replayed if its follow-up read fails; it reports the refresh is pending. Legacy callers omitting return_state retain the old response.

## 4. Database, cache and reliability

Migration **005_phase1_reads.sql** creates indexes on scoped status/order dates, restaurant/rider status, city, ticket/resource scope, menu section/availability and delivered rider history. It adds statement-level catalogue-change triggers for restaurants, dishes, stock, resources, ratings and platform settings. Notifications are emitted only at commit. No columns or tables are deleted and no business records are reseeded.

Redis caches public catalogue data only: 10-second TTL, up to 512 KiB per value. Old generation entries expire; no shared-cache flush. When Redis fails, reads fall back to PostgreSQL and rate limiting falls back to capped per-process counters. Cache invalidation is asynchronous/best-effort; checkout revalidates directly against PostgreSQL. Configure a private, authenticated, controlled Redis deployment for production; do not expose the development instance. Use separate production rate-limit and cache capacity/policies to avoid eviction of hot counters.

IP defaults: 1200 reads/min, 240 writes/min; authenticated user defaults: 600 reads/min, 120 writes/min. These are fixed-window controls, not a distributed DDoS defense; tune based on NAT/proxy behavior and load tests. The application trusts the peer address, not arbitrary forwarding headers. Static food/photo reads and signed payment webhooks bypass IP throttle. Maintain separate reverse-proxy/edge controls.

WebSockets provide scoped refresh hints, not financial/customer payloads or a durable event log. One PostgreSQL LISTEN connection per API process; bounded eight-slot coalescing queues and configurable 2000 sockets/process, 5/user/process. Jittered retry and periodic HTTP reconciliation cover missed events. Hidden tab refresh may be slower. Retain existing payment, OTP, tracking and push integration paths.

The existing background worker schedules maintenance, claims jobs with leases, retries and marks exhausted jobs dead. The new retry endpoint is role-checked and audited; it resets only dead maintenance jobs. It intentionally cannot replay payments, notifications or arbitrary jobs. Use Swagger to inspect/retry maintenance.

## 5. Install and upgrade (Windows)

1. Stop previous API, maintenance/push workers and frontend servers.
2. **Back up existing PostgreSQL database** using pgAdmin Backup or pg_dump. Preserve the same existing backend .env and handover key (backend/data/swadconnect.handover.key or configured external file), and any custom frontend .env files. Do not share credentials.
3. Extract the ZIP into a new folder. Enter the inner swadconnect directory. Copy the working .env/key into the new backend. Do not overwrite your existing project or re-import SQLite; use the same PostgreSQL database. Do not run demo seed/admin creation for your current installation.
4. From the inner directory:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
notepad .env
```

Keep the working SWAD_DATABASE_URL. For local Redis, install Docker Desktop or use WSL2; if Docker is already running, start the existing Redis container or create a private loopback container once (see docs/scaling.md). Add these lines **inside .env**, not at the PowerShell prompt:

```dotenv
SWAD_REDIS_URL=redis://127.0.0.1:6379/0
SWAD_CACHE_NAMESPACE=swadconnect-local
# SWAD_API_READ_PER_MINUTE=1200
# SWAD_API_WRITE_PER_MINUTE=240
# SWAD_USER_READ_PER_MINUTE=600
# SWAD_USER_WRITE_PER_MINUTE=120
# SWAD_WS_MAX_CONNECTIONS=2000
# SWAD_WS_MAX_PER_USER=5
```

Use your existing PostGIS setting only if the extension has been installed in the current database; otherwise leave SWAD_POSTGIS_ENABLED=false. See docs/scaling.md for extension setup. Redis is optional for local use.

5. Start API:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Startup applies migration 005 automatically. Use the application owner or coordinate with the database administrator to run index/trigger migration; no superuser grant to the app. For large existing tables, schedule a maintenance window because regular CREATE INDEX can block writes.

6. In another terminal in backend:

```powershell
.\.venv\Scripts\python.exe -m app.connected.task_worker
```

7. In a third terminal at the inner project root (package.json present):

```powershell
npm.cmd install
npm.cmd run dev
```

Open admin http://localhost:5181, partner http://localhost:5182, rider http://localhost:5183, customer http://localhost:5184. Use the existing sign-ins. Health: http://127.0.0.1:8000/health. Swagger: http://127.0.0.1:8000/docs.

### SQL checks (pgAdmin, connected to your swadconnect DB)

```sql
SELECT version, applied_at FROM swad_schema_migrations ORDER BY version;
SELECT tablename, indexname FROM pg_indexes
WHERE schemaname = current_schema()
  AND indexname IN ('orders_rest_status_page','orders_customer_status_page',
                    'dishes_section_page','orders_rider_delivered_at');
SELECT status, count(*) FROM orders GROUP BY status;
SELECT status, count(*) FROM background_jobs GROUP BY status;
```

Expect version 5 after startup. Optional PostGIS migration version 100 may already exist. SQL access requires appropriate read permission; the SwadConnect web login is not a PostgreSQL login. Avoid granting broad privileges to solve permission problems.

## 6. Verification

- TypeScript typecheck passed for admin, partner, rider and customer.
- Production Vite builds passed for all four apps.
- Real PostgreSQL 16.2 and real Redis 6.2.14: **73 passed, 1 skipped**, with one pre-existing TestClient deprecation warning. PostGIS extension test skipped because the extension was not installed in this isolated environment.
- New Phase 1 tests passed: traversing pages without duplicates, scope/permission rejection, exact aggregates, compact commands, photos after save, committed catalogue invalidation, job retry authorization and socket queues/caps. Existing payment, tracking, checkout, stock, catalogue photo and migration regression tests passed.
- The test data and secrets were isolated; no existing SwadConnect database or local Windows installation was modified.
- Real Chromium smoke at 390px mobile viewport against running Vite + FastAPI + PostgreSQL: admin orders, partner menu (including search), rider delivery history, customer orders (including navigation to order detail) all passed page 1-to-2 navigation, no detected horizontal overflow or uncaught page errors, no legacy snapshot requests on the tested screens.
- These are targeted browser checks, not a complete desktop/tablet/mobile, device accessibility or production UAT matrix. Use Playwright/Sauce Labs for a complete route, device, network and accessibility matrix before pilot.

### Repeat backend tests

Run against a **dedicated disposable test database**, never the production database. Install backend requirements and requirements-dev.txt. In PowerShell from backend:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:SWAD_TEST_DATABASE_URL = "postgresql://TEST_USER:TEST_PASSWORD@127.0.0.1:5432/swadconnect_test"
$env:SWAD_TEST_REDIS_URL = "redis://127.0.0.1:6379/0"
.\.venv\Scripts\python.exe -m pytest -q
```

Replace the placeholders in the test DSN and URL-encode the password if required. The suite creates and drops randomized schemas; the test user needs permission for those operations. To run optional spatial tests, install PostGIS in that test DB and set $env:SWAD_TEST_POSTGIS = "1". Do not use live integrations or real customer data in tests.

## 7. Remaining work / release boundaries

The whole project is not production-ready by virtue of these changes. Specifically:

1. Customer city home/search still fetches all restaurants in the selected city and their menus to preserve existing food suggestions, price/protein filters and distance behavior. Customer account/favourites and detailed menu projections still need fully bounded, serviceable geospatial/dish search and lazy loading. Add paginated resource/admin finance and report materialization/exports. Some small account data (favourites, addresses, tickets, partner outlets/resources) can grow and should be bounded.
2. Add/verify serviceability by delivery polygons, accurate road distance/ETA, and actual PostGIS deployment/queries. Run performance tests with realistic data, concurrent users, inserts, and skew.
3. Exact list counts/aggregates still scan matching history; evaluate summaries, precomputed KPIs, appropriate partitioning and search indexes via EXPLAIN (ANALYZE, BUFFERS) on production-like staging. Wildcard text matching is not indexed search.
4. Add durable queue/outbox for critical async payment/notification events, reconciliation and finance ledger; stronger provider webhook idempotency/replay, dead-letter administration and observability. The retry API only covers maintenance.
5. Full Phase 1 core pilot gates from the broader roadmap are still open: document access/privacy and retention policies, finance ledger reconciliation, administrative exception flows, production serviceability, approved live/sandbox provider E2E tests and security/UAT signoff. Existing role controls are retained and paginated reads are tested, not a comprehensive security assessment.
6. Production deployment phase: private infrastructure, TLS/WSS, proxy/auth rate control, secrets manager, least-privilege roles, automated CI/CD, monitoring, alerting, restore/rollback drills and media storage/CDN.
7. Capacity phase: realistic traffic model, performance budgets, peak/soak/failover tests and measured city pilot. 20 million registered users is a product target, not proof of 20 million concurrent users; this release establishes a stronger foundation only.

## 8. Modified and added source files

### Modified (36 existing files)

- `README.md`
- `apps/admin/src/pages/Customers.tsx`
- `apps/admin/src/pages/Dashboard.tsx`
- `apps/admin/src/pages/Orders.tsx`
- `apps/admin/src/pages/Restaurants.tsx`
- `apps/admin/src/pages/Riders.tsx`
- `apps/admin/src/pages/Support.tsx`
- `apps/admin/src/store/selectors.ts`
- `apps/admin/src/types.ts`
- `apps/customer/src/pages/Home.tsx`
- `apps/customer/src/pages/Orders.tsx`
- `apps/customer/src/store/useCustomerStore.ts`
- `apps/customer/src/types.ts`
- `apps/partner/src/components/Layout.tsx`
- `apps/partner/src/pages/Menu.tsx`
- `apps/partner/src/pages/Orders.tsx`
- `apps/partner/src/pages/Overview.tsx`
- `apps/partner/src/pages/Reviews.tsx`
- `apps/partner/src/store/usePartnerStore.ts`
- `apps/partner/src/types.ts`
- `apps/rider/src/pages/Deliveries.tsx`
- `apps/rider/src/pages/Earnings.tsx`
- `apps/rider/src/store/useRiderStore.ts`
- `apps/rider/src/types.ts`
- `backend/.env.example`
- `backend/README.md`
- `backend/app/connected/api.py`
- `backend/app/connected/cache.py`
- `backend/app/connected/domain.py`
- `backend/app/connected/pagination.py`
- `backend/app/connected/realtime.py`
- `backend/app/connected/security.py`
- `backend/app/main.py`
- `packages/shared/src/api/connected.ts`
- `packages/ui/src/components/ConnectedGate.tsx`
- `packages/ui/src/index.ts`

### New (7 files)

- `backend/app/connected/migrations/005_phase1_reads.sql`
- `backend/app/connected/rate_limit.py`
- `backend/app/connected/views.py`
- `backend/tests/test_phase1.py`
- `docs/phase1-backend-optimization.md`
- `packages/ui/src/components/ServerPageControls.tsx`
- `packages/ui/src/hooks/useServerPage.ts`

The prior ZIP is unchanged. The new archive contains full source, all four apps, setup guidance, and regression tests (not dependencies or local test data).
