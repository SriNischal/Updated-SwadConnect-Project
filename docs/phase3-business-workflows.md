# SwadConnect — Phase 3 connected business workflows

**Implementation date:** 24 December 2026  
**Baseline:** SwadConnect Phase 1 Backend Optimization project  
**Delivery stage:** Integrated local-development pilot (not production sign-off)

## 1. Scope and architecture

This delivery moves selected advanced modules from request/preview forms into
working, role-authorized PostgreSQL transactions. The existing React/Vite apps,
FastAPI endpoints, PostgreSQL data, session authentication, Redis cache/rate
limiting, optional PostGIS support, WebSocket refresh hints, background job
worker, existing payments/OTP/maps/push integration adapters and catalogue
photos are retained. The four apps remain separate interfaces over one backend.
There are no new third-party application dependencies for this increment.

| App | Connected Phase 3 feature | Where to open |
|---|---|---|
| Customer | Scheduled booking and cancellation | Cart → Checkout → Schedule; More services → Scheduled orders |
| Customer | Private group cart and host checkout | More services → Group ordering |
| Customer | Non-cash point ledger and referral codes | More services → Reward points & referrals |
| Customer | Search with location, price, vegetarian and protein filters, paged results | Search |
| Restaurant | Real stock counts, search and low/zero/untracked filters | Business tools → Inventory |
| Restaurant | Future booking visibility | Orders → Scheduled bookings |
| Rider | Record and monitor cash collection receipts | Earnings → Cash deposit & reconciliation |
| Admin | Scoped city/locality service rules | Platform tools → Cities & delivery zones |
| Admin | Confirm or reject rider cash receipt | Platform tools → COD cash reconciliation |

## 2. Scheduled bookings — end-to-end

1. Customer adds available items, chooses a saved serviceable address and receives the server quote.
2. Customer chooses Schedule and a target delivery date/time in IST within seven
   days. The release time allows the restaurant's estimated lead time plus a
   buffer, with a minimum 30-minute lead time and at least five minutes until
   release. The customer uses cash on delivery; no payment is collected.
3. Server persists a pending booking, expected price, saved address snapshot,
   chosen dishes/options and idempotency key. Restaurant sees the pending booking.
4. Worker checks due bookings, using a bounded batch of 20 on each maintenance
   execution (nominally once per minute). PostgreSQL row locking protects against
   duplicate release. It revalidates the account, address, service area, acceptance,
   menu availability, stock and total.
5. If validation succeeds, the booking becomes an ordinary COD order in the
   existing customer/restaurant/admin/rider order lifecycle. If it fails or is more
   than fifteen minutes past release time, booking becomes failed and customer is
   notified. No charge is collected. Cancellation is available before release.
6. Target timing is an estimate; pending bookings do not reserve food or fix
   prices. Restaurant should not prepare before the booking appears as an order.

## 3. Shared group cart

One signed-in customer creates a private group for a single restaurant using
their current cart. The host shares an invitation code with other signed-in
customers; a group supports up to eight members and twelve submitted lines per
member, with a deadline from five minutes to 24 hours. Members manage their own
items and use their individual app cart to submit selections. Members can
refresh group changes and the screen polls while visible. They do not get the
host's private saved address or order ID.

The host requests a fresh server quote for their saved address. The backend
merges identical dish/options, validates availability and stock, and requires an
unchanged group revision and total at checkout. Checkout is host-only, COD-only,
and idempotent. The final order is part of the existing order lifecycle. Hosts
can cancel an open group. Expired groups cannot be edited or ordered. There is no
split billing, participant payment, cross-restaurant cart, or online group charge.

## 4. Rewards and referrals

Points are non-cash and not convertible or redeemable in this release. The
existing delivered-order event writes ten points per qualifying delivery into a
deduplicated ledger. A user can generate a referral code and an eligible customer
can apply somebody else's code before their first order. Following the invitee's
first delivered order, both invitee and inviter earn 25 additional points.
Self-referrals, re-attribution and repeated ledger entries are blocked.
Historical deliveries are not backfilled. The customer can inspect their points,
code and recent activity. Programme values are pilot defaults; abuse analysis,
expiry, redemption and membership billing require future rules and controls.

## 5. Search, recommendation and delivery serviceability

Search now requests bounded result pages from PostgreSQL using selected city
and locality, optional coordinates, text, category (dishes/restaurants),
vegetarian, base menu price and published protein (20 g or more). It checks
available dishes, stock, restaurant approvals/acceptance/day off and configured
zones before ranking by straight-line distance and unique ID. Cursor paging
returns a limited page rather than loading every result and nested menu in the
browser. Where coordinates are absent, exact locality matching is used (or
city browsing if locality is absent); distance cannot be guaranteed. Open a
restaurant to load its menu. The customer home also uses stored diet/budget
preferences when prioritizing suggestions and applies serviceability rules.
Nutrition is based on restaurant-entered information, not medical verification.
A ₹199 filter refers to base menu price, excluding extras and fees.

Admin creates or updates a delivery rule scoped to a city and locality:
enabled/disabled, radius in kilometres, minimum food subtotal in rupees.
The stricter applicable origin/destination rule and platform radius apply.
Existing legacy closures remain effective. Discovery excludes closed/out-of-range
restaurants; actual checkout is authoritative and additionally enforces minimum
subtotal. Exact names and Haversine straight-line distances are a pilot
implementation; not polygon, street coverage or actual routing. Search
projection still reads menus for the selected restaurants internally; high-load
query plans, trigram/full-text indices, PostGIS geospatial search and bounded
home feeds should be improved and measured before scale.

## 6. Partner stock counts

Select the owned restaurant, search dishes, and filter all/low/zero/untracked.
Set actual remaining portions and an alert threshold. The server checks the
previous quantity, threshold and update timestamp so stale data cannot silently
overwrite a sale or another count. A conflicting update returns HTTP 409 and
requires recounting after refresh. The existing checkout deducts quantity
transactionally and prevents sale of tracked zero/insufficient stock. Partners
can inspect pending bookings independently of live kitchen orders. Counts are
operational portions, not procurement, ingredient recipes or accounting stock.

## 7. COD receipt review

Rider submits amount and a collection-centre receipt reference (no sensitive
bank credentials). A pending receipt does not reduce their recorded outstanding
COD. There can be only one pending receipt per rider. Rider can cancel pending
receipt; authorized admin independently verifies physical collection or a trusted
external receipt and records a review note, then confirms or rejects.

Confirmation atomically reduces the rider's recorded balance once, writes an
existing cash-record entry and audit event, and records reviewer/time. Rejection
or cancellation leaves balance unchanged. Current pending receipts block the
old direct administrative cash collection action. Requests are idempotent;
duplicate confirmation, invalid amount and access by another role are rejected.
This is internal reconciliation only. No money is transferred, receipt is not
automatically bank-verified, and the app does not represent a bank/payment
gateway. Production requires separation of duties, reconciliation procedures,
financial audit and appropriate provider/legal review.

## 8. Database migration and internal API

New additive migration: `backend/app/connected/migrations/006_phase3_operations.sql`.
Existing database and all current users are retained. It creates:

- `delivery_zones` — unique normalized city/locality; indexed, validated rules.
- `scheduled_orders` — status, request snapshot, release time and linked order;
  unique request/release keys; customer, restaurant and due-booking indexes.
- `group_orders`, `group_members` — host, private invite, deadline, group revision
  and membership-scoped selections.
- `reward_codes`, `reward_referrals`, `reward_ledger` — attribution and immutable
  application ledger entries with unique order/event keys.
- `cash_deposits` — pending/reviewed receipts, unique request, optional linked
  old cash record, reviewer and note. Partial unique pending-rider index.

It adds catalogue invalidation for delivery-zone updates and a cash record
lookup index. Existing migrations remain intact. Keys and checks are enforced
by PostgreSQL as well as API validation.

All endpoints below are prefixed with `/api/v1`. Explore models and responses
in Swagger at http://127.0.0.1:8000/docs with a valid role's Bearer token.

| Method | Route | Role / purpose |
|---|---|---|
| GET | /customer/discovery/page | Customer; serviceable, filtered search |
| POST | /customer/scheduled-orders | Save a pending booking |
| GET | /customer/scheduled-orders/page | Own booking list |
| POST | /customer/scheduled-orders/{booking_id}/cancel | Cancel own pending booking |
| GET | /partner/scheduled-orders/page | View own restaurant bookings |
| POST | /customer/group-orders | Create a shared cart |
| POST | /customer/group-orders/join | Join by private code |
| GET | /customer/group-orders/page | Member's group list |
| GET | /customer/group-orders/{group_id} | Member view |
| POST | /customer/group-orders/{group_id}/items | Replace own member selections |
| POST | /customer/group-orders/{group_id}/quote | Host quote |
| POST | /customer/group-orders/{group_id}/checkout | Host COD checkout |
| POST | /customer/group-orders/{group_id}/cancel | Host cancel |
| GET | /customer/rewards | Points ledger summary |
| POST | /customer/rewards/invite | Generate invite |
| POST | /customer/rewards/referral | Attribute referral |
| GET | /partner/inventory/page | Owned restaurant inventory |
| POST | /partner/inventory/{dish_id} | Update count with conflict check |
| GET | /admin/delivery-zones/page | Zone list |
| POST | /admin/delivery-zones | Save city/locality rule |
| GET | /rider/cash-deposits/page | Own receipts and balance |
| POST | /rider/cash-deposits | Submit receipt |
| POST | /rider/cash-deposits/{deposit_id}/cancel | Cancel own pending receipt |
| GET | /admin/cash-deposits/page | Admin receipt review queue |
| POST | /admin/cash-deposits/{deposit_id}/review | Confirm or reject independently verified receipt |

## 9. Upgrade on Windows — preserve your existing PostgreSQL

You already have an existing PostgreSQL database. Do not drop it, create a
second database for this update, reimport SQLite, or regenerate your existing
handover key. Back up both project and PostgreSQL first (use pgAdmin backup, or
your configured pg_dump; verify restore in a separate test database). Stop the
old backend, worker and frontend processes. Extract the new ZIP into a new
folder, and retain the old one as rollback source. Copy only your working
`backend/.env` and existing private `backend/data/swadconnect.handover.key` (if
using the local generated key; otherwise retain the configured original key
file path/secret) and any locally required integrations configuration securely.
Do not copy the old virtual environment or node_modules.

**Terminal 1 — backend**, from the inner swadconnect folder:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
notepad .env
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Existing integration dependencies, if used, can be installed with
`pip install -r requirements-integrations.txt` using the virtual environment.
Leave SWAD_DATABASE_URL pointing at the existing database with the working
credentials. Keep Redis and PostGIS settings from the previous installation;
Redis is optional for local pilot, and PostGIS should be enabled only if already
installed. See docs/scaling.md. Do not execute a dotenv assignment as a
PowerShell command. API startup runs migration 006 automatically using the
configured owner; coordinate with the DBA if schema ownership is different.
An index on the existing cash records may lock writes during migration;
use a planned maintenance window on nontrivial datasets.

**Terminal 2 — worker**, in the new backend folder:
```powershell
.\.venv\Scripts\python.exe -m app.connected.task_worker
```
Keep it running: scheduled bookings do not leave the pending state without the
worker. Don't deliberately stop it while accepting bookings.

**Terminal 3 — all frontend apps**, in the inner swadconnect folder containing
package.json:
```powershell
npm.cmd install
npm.cmd run dev
```
Open Admin http://localhost:5181, Partner http://localhost:5182,
Rider http://localhost:5183, Customer http://localhost:5184. Sign in with
existing accounts. Backend /health and /docs are at port 8000. If only one app
is needed, use npm.cmd run dev:admin, dev:partner, dev:rider or dev:customer.

Use the Phase 1 upgrade guide for Redis and other existing infrastructure.
Do not run demo seeding or create replacement logins against a live database.

## 10. Verification SQL and test workflow

Run in pgAdmin connected to the correct database, preferably using a separate
read-only QA role with approved schema SELECT permissions.

```sql
SELECT version, applied_at FROM swad_schema_migrations ORDER BY version;
SELECT status, count(*) FROM scheduled_orders GROUP BY status;
SELECT status, count(*) FROM group_orders GROUP BY status;
SELECT kind, count(*), sum(points) FROM reward_ledger GROUP BY kind;
SELECT city, area, enabled, radius_km, minimum_paise FROM delivery_zones;
SELECT status, count(*), sum(amount_paise)/100.0
FROM cash_deposits GROUP BY status;
SELECT status, count(*) FROM background_jobs GROUP BY status;
```

Migration version 6 should appear. Empty business tables are correct until new
actions are performed. These SELECTs do not create or change orders or balances.

Use a separate dedicated PostgreSQL test database for automated verification.
The tests use random schemas and do not target the production database.
Set SWAD_TEST_DATABASE_URL and optionally SWAD_TEST_REDIS_URL to test instances,
then from backend run:
```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m pytest -q
```
From the project root:
```powershell
npm.cmd run typecheck
npm.cmd run build
```

## 11. Release status

- Actual PostgreSQL 16 and Redis test instance: complete automated backend
  regression: **78 passed, 1 skipped** (optional PostGIS extension test).
  The skipped case requires an installed PostGIS extension. One dependency
  deprecation warning concerns the Starlette TestClient/httpx compatibility.
- New Phase 3 backend integration tests: **5 passed** independently.
  Scenarios cover booking release/cancellation/stock changes, group invitations,
  authorization and revision conflicts, rewards deduplication, zone enforcement,
  stock conflicts, COD confirmation/rejection/no double debit, discovery filters
  and consecutive cursor pages.
- TypeScript validation and Vite production builds: passed for all four apps.
- Headless Chromium browser smoke: **9 scenarios passed**, each with document
  overflow checked at 320, 390, 768 and 1440 px. The final run recorded no
  uncaught page errors. The test exercised admin zone save, partner stock
  save, rider receipt submission, admin receipt confirmation, customer search,
  group-screen loading, reward code generation, actual scheduled checkout
  (HTTP 201), and partner booking-screen loading. Group participant checkout
  and booking release were covered by backend integration tests. No native
  physical-device, full accessibility, or provider sandbox tests in this run.

## 12. Remaining implementation and production work

This is a useful integrated Phase 3 pilot, not every advanced marketplace feature.
Remaining: automatic rider matching/dispatch and route optimization; polygon
service areas, PostGIS-optimized search; dedicated search service and full
personalization, recommendations/ML; secure KYC file workflows and delegated
staff granular RBAC; payment provider reconciliation, refund/settlement automation,
payouts, split payment, regulated wallet and membership billing; incentive
policies and fraud/abuse defense; partner promotion analytics, dynamic pricing,
support automation and real emergency workflows; production notifications and
real maps/payment/OTP provider credentials and independent tests. Native mobile
packaging and real-device offline/accessibility testing are separate work.

As requested, cloud deployment, CI/CD, central monitoring, load testing,
production security review, backup/restore drills and disaster recovery are
deferred. The existing foundation is not evidence that 20 million users can
be handled. Define peak concurrent sessions, orders per second, geo-search and
tracking update rates, queue backlogs and SLA/SLOs; benchmark and address the
results before launch. Keep old application release and verified database
backup; do not blindly downgrade a database once new orders have occurred.

## 13. Complete change manifest

Modified existing files (23):

- `README.md`
- `apps/admin/src/pages/PlatformTools.tsx`
- `apps/admin/src/pages/Riders.tsx`
- `apps/customer/src/data/catalog.ts`
- `apps/customer/src/lib/nearby.ts`
- `apps/customer/src/pages/Checkout.tsx`
- `apps/customer/src/pages/Home.tsx`
- `apps/customer/src/pages/Orders.tsx`
- `apps/customer/src/pages/Search.tsx`
- `apps/customer/src/pages/Services.tsx`
- `apps/customer/src/store/useCustomerStore.ts`
- `apps/customer/src/types.ts`
- `apps/partner/src/pages/BusinessTools.tsx`
- `apps/partner/src/pages/Orders.tsx`
- `apps/rider/src/pages/Earnings.tsx`
- `apps/rider/src/pages/RiderTools.tsx`
- `backend/app/connected/actions.py`
- `backend/app/connected/domain.py`
- `backend/app/connected/task_worker.py`
- `backend/app/connected/views.py`
- `backend/app/connected/workflows.py`
- `backend/app/main.py`
- `packages/ui/src/index.ts`

New files (8):

- `backend/app/connected/migrations/006_phase3_operations.sql`
- `backend/app/connected/phase3.py`
- `backend/tests/test_phase3.py`
- `apps/customer/src/pages/Phase3Services.tsx`
- `apps/partner/src/pages/Phase3Partner.tsx`
- `apps/admin/src/pages/DeliveryZones.tsx`
- `packages/ui/src/components/CashReconciliation.tsx`
- `docs/phase3-business-workflows.md`

All original source files are included. No database dumps, actual .env, test data, credentials, node_modules, generated builds, or virtual environments are bundled. The older Phase 1 report remains historical.
