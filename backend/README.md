# SwadConnect Shared Backend (connected development build)

FastAPI serves all four React apps with one persistent, transactional PostgreSQL database. The previous SQLAlchemy/PostgreSQL files under `app/models`, `app/core`, `app/api/v1/endpoints` and `alembic` are inactive historical scaffolding retained for reference; they are not imported by the running API. The active code lives in `app/connected`. No 501 placeholder routes are mounted.

## Windows local setup (PostgreSQL required)

First create PostgreSQL database and role using [PostgreSQL setup and migration](../docs/postgresql-migration.md). From the inner project directory containing package.json:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env to point to your database.
```

If migrating existing SQLite data, use the migration CLI before creating any account. For a brand-new database choose **one** of these initialization options:

- Empty real-development database (recommended if you want to add your own restaurants):

```powershell
.\.venv\Scripts\python.exe -m app.connected.cli admin --email admin@example.com --name "SwadConnect Admin"
```

Enter and confirm an admin password. Register partner, customer and rider accounts from each app's sign-in screen. Public admin registration is deliberately disabled.

- Optional illustrative test catalogue, only on an empty database:

```powershell
.\.venv\Scripts\python.exe -m app.connected.seed
```

Choose the password. Four sample accounts share the password you entered: admin@swad.local, partner@swad.local, customer@swad.local, rider@swad.local. The source seed contains 12 sample restaurants (84 dishes) in Delhi NCR, Hyderabad and Vijayawada with original project food images; sample restaurants and the sample rider are pre-approved for testing only. Never import those fake restaurants or accounts into production. The command refuses to overwrite a nonempty database.

Start the backend from backend/:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Open http://localhost:8000/docs for the interactive API specification and http://localhost:8000/health for the connection test.

Open a second terminal in the root (not backend/):

```powershell
npm.cmd install
npm.cmd run dev
```

Admin http://localhost:5181 · Partner http://localhost:5182 · Rider http://localhost:5183 · Customer http://localhost:5184.

On Linux/macOS, use `python3 -m venv .venv`, `.venv/bin/python`, and `npm`. Connected mode is default. A local PostgreSQL server is required; no Supabase, Base44, SMS or payment vendor account is required to run the development build. Docker users may instead use `docker compose up --build` and provision accounts with `docker compose exec api python -m app.connected.cli admin --email admin@example.com`.

## Runtime data and persistence

The first startup applies versioned PostgreSQL schema migrations using the configured database. PostgreSQL uses foreign keys and explicit repeatable-read/serializable transactions. The handover-code secret file is generated under backend/data on the first order. Back up the database and secret securely. Override the key path or secret using .env.example. A new database begins empty. Do not delete a database to reset actual business data.

For public production deployments, capacity planning, TLS, deployment secrets, email verification/OTP and robust session recovery, infrastructure rate limiting, backups, retention and monitoring require a separate rollout. The active SQL migrations are under app/connected/migrations; the old ORM/Alembic draft remains inactive.

## Endpoint contract

All API calls use `/api/v1`. Register with `POST /auth/register` (customer/partner/rider only), or sign in with `POST /auth/login`. The response includes an opaque bearer access token. Use `Authorization: Bearer <token>` thereafter. `GET /auth/me`, `POST /auth/logout` are supported.

Each connected frontend uses authenticated WebSocket change hints, focused `GET /{role}/view?path=...` reads and cursor pages on migrated screens (roughly 30 seconds live, 5 seconds fallback, and 120 seconds in hidden tabs). The legacy `/state` endpoints remain compatible. See [Phase 1](../docs/phase1-backend-optimization.md). See [scaling guide](../docs/scaling.md) for Redis, PostGIS, pagination and the worker. The API returns **only** data for the authenticated account and role. Partner state optionally accepts `?restaurant_id=<integer>` to switch owned restaurants. Commands are `POST /{role}/actions/{action}` with JSON `{"args":[...], "restaurant_id":null}`. The response is `{"state":{...},"result":...}`. The server allowlists commands, validates arguments and owns the data. New clients send `return_state:false`, receive the result and refresh the focused view after the committed mutation. Older clients still receive the compatibility snapshot; other apps refresh on scoped change hints or periodic reconciliation. The OpenAPI docs also expose restaurant discovery, cart quote, customer order creation and lookup, admin collections, partner menus/orders, rider requests/deliveries. Unknown actions fail rather than fabricating success.

Examples (after sign-in with the relevant role):

- Partner `createRestaurant`: args `["My Kitchen"]`; `saveProfile`: args `[profile]`; `saveDish`: args `[dish]`; `setAccepting`: args `[true]`.
- Admin `verifyRestaurantDocuments`, `approveRestaurant`, `suspendRestaurant`: args `[restaurantId]`.
- Customer `POST /customer/cart/quote`: restaurant_id (public string), address_id (owned string), lines (dishId, qty, options), coupon, tip, donate=false. Quote returns server-priced lines and bill. Connected checkout creates the order with payment=cod, expected_total, and unique idempotency key.
- Partner `acceptOrder`: args `[orderId,prepMinutes]`; `moveOrder`: args `[orderId,"ready"]`.
- Admin `assignRider`: args `[orderId,riderId]`, or verified online riders in the same city accept available requests.
- Rider `accept`: args `[orderId]`; `step`: args `[orderId,"atRest"]`, then `"picked"` once the kitchen marks ready, then `"atCust"`. `deliver`: args `[orderId,customerCode]`. The code is never in the rider's API payload, and repeated wrong attempts are limited.
- Customer `rateOrder`: args `[orderId,foodStars,riderStars,text]`; `createTicket`: args `[orderIdOrNull,topic,message]`.
- Admin `markPaid`: args `["r:<orderId>" or "d:<orderId>","externalPaymentReference"]`. Only delivered-order settlements can be recorded once. No payment is initiated.

## Current tables

users, sessions, restaurants, dishes, rider_profiles, customer_profiles, addresses, favourites, orders, order_events, delivery_rejections, ratings, restaurant_resources (offers, ad drafts, staff contacts), tickets, notifications, platform_settings, audit_log, settlements, cash_records. All core associations use explicit foreign keys; historical order line prices, fees, estimates, discounts and settlement terms are stored as immutable order snapshots. PostgreSQL is the active persistence engine; data is not independently saved in four browsers.

## Tests

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
$env:SWAD_TEST_DATABASE_URL = "postgresql://swad_app:YOUR_PASSWORD@localhost:5432/swadconnect_test"
.\.venv\Scripts\python.exe -m pytest -q
```

The backend integration tests use a real PostgreSQL test database with new isolated schemas. Set SWAD_TEST_DATABASE_URL before running them. They test the complete order lifecycle, invalid role/ownership, tampered pricing, duplicate retries, competing rider acceptance, wrong delivery code, app visibility, settlements, ticket reply and restart persistence. `python -m unittest tests.test_connected -v` also runs that test without pytest.

The connected browser smoke test in scripts/connected_browser_smoke.py is for a **fresh isolated test database** with a test admin seeded as admin@ui.test with password testpassword123. It launches browser contexts for each running app, registers three accounts and creates/fulfills an order. Do not run against real data. See docs/connected-backend.md for detailed manual flow and limitations.

## Integration boundaries (current release)

See [Connected integration guide](../docs/connected-integrations.md) for configured Google Maps, Razorpay, Twilio Verify, Firebase, live tracking, additive schema, feature workflow endpoints, test setup and limitations. The default development configuration requires no external credentials and supports COD, password login and in-app notifications. External providers require owner-supplied configuration and live testing. Wallet, scheduling, KYC uploads, bank transfers, memberships, upstream integrations and numerous advanced workflows remain request-only or limited. Use the actual active /docs OpenAPI rather than the inactive draft routes.

## Phase 4 customer operations

See [customer operations guide](../docs/phase4-customer-operations.md) for migration 007, APIs, verification, upgrade instructions and launch limitations. The new API routes are under /api/v1/customer/operations and /api/v1/auth/customer-registration; existing role APIs are unchanged. Account deletion requests are durable manual-review cases, not immediate data erasure.
