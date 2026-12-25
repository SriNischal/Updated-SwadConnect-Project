# SwadConnect — Connected food delivery platform

All four React/Vite/TypeScript apps now share the FastAPI + PostgreSQL backend. The prior premium UI and optional sample-data demo are retained. **Connected mode is the default.** This is a runnable development platform, not a production deployment.

| Application | Folder | Local URL |
| --- | --- | --- |
| Admin | apps/admin | http://localhost:5181 |
| Restaurant partner | apps/partner | http://localhost:5182 |
| Rider | apps/rider | http://localhost:5183 |
| Customer | apps/customer | http://localhost:5184 |
| Shared API | backend | http://localhost:8000/docs |

## Android and iOS mobile QA builds

All four role-specific React applications now have Capacitor native projects, app identities, icons and foreground GPS adapters. Build an Android sample-data preview APK, a USB-connected debug APK, or prepare an iOS Xcode project. See [Mobile review and installation guide](docs/mobile-apps.md). These are hybrid test apps, not app-store releases.

## Phase 3 connected business workflows

Adds live scheduled bookings, private group carts, non-cash points and referrals, location-aware paginated discovery, partner stock counts, admin delivery rules and independently reviewed COD receipts. Upgrade the existing database in place; keep the background worker running for scheduled bookings. See [Phase 3 implementation and Windows upgrade guide](docs/phase3-business-workflows.md). Cloud infrastructure and regulated financial services are still separate work.

## Phase 1 backend optimization

Screen-specific reads and cursor-paginated lists are now used in all four connected apps. See [Phase 1 implementation and upgrade report](docs/phase1-backend-optimization.md) for the exact coverage, test results and remaining pilot work.

## Scaling upgrade (existing PostgreSQL users)

**Already running the PostgreSQL edition?** Follow [the scaling upgrade guide](docs/scaling.md) to preserve your existing database and login accounts, enable Redis/PostGIS, and run the background worker. Do not initialize a second database or re-import SQLite.

## Automatic and shared partner/customer photos

Dishes with no supplied photo automatically receive a labelled matching illustration (or neutral placeholder). Manual additions, CSV imports and existing image-less dishes are supported in connected mode. See [automatic dish photos and upgrade instructions](docs/automatic-dish-photos.md).

Upload dish photos in Partner → Menu and a cover/logo in Partner → Restaurant profile.
Saved photos are stored in the shared PostgreSQL backend and used by the customer
catalogue. For upgrading your current installation, see
[shared catalogue photo setup](docs/catalogue-photos.md).

## Quick start (Windows)

1. Install Python 3.11+, Node.js 20+ and PostgreSQL 16 or newer. Create a database and dedicated user as described in [PostgreSQL setup and migration](docs/postgresql-migration.md).
2. Extract the ZIP and enter the inner swadconnect folder (the one containing package.json).
3. In a PowerShell terminal, install the backend and create your admin account:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Edit .env with your own PostgreSQL connection URL before continuing.
.\.venv\Scripts\python.exe -m app.connected.cli admin --email admin@example.com
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

If you are upgrading from SQLite, run the migration **before** creating new users. [PostgreSQL migration guide](docs/postgresql-migration.md). The CLI privately prompts for the admin password. If you prefer a demo database with 12 restaurants and 84 dishes instead, run `python -m app.connected.seed` (using the venv Python) **instead of** the admin CLI on an empty database; choose a password for the four sample accounts.

4. Leave the backend terminal running. Open a second PowerShell terminal in the root project:

```powershell
npm.cmd install
npm.cmd run dev
```

5. Open the four URLs above. Create partner, rider and customer accounts in their respective apps, and log in to admin using the account you created. The apps receive live change hints and periodically reconcile or fall back to polling. See [Connected backend guide](docs/connected-backend.md) for the complete workflow.

For all builds: `npm.cmd run typecheck`, `npm.cmd run build`. To run only one app: `npm.cmd run dev:customer` (or :admin, :partner, :rider). Do not turn off the backend during connected-mode use.

### Architecture

```
Customer / Partner / Admin / Rider apps
         | authenticated role-specific state + commands
         v
FastAPI app/connected: validation, ownership, lifecycle, price quote
         | explicit database transactions
         v
PostgreSQL: users, restaurants, menus, orders, addresses, assignments, events,
        reviews, tickets, notifications, settings, cash and settlements
```

The active server routes are documented in backend/README.md and OpenAPI at /docs. The old PostgreSQL/ORM draft and prototype REST contracts are retained as inactive references. Vite proxies /api to 127.0.0.1:8000. PostgreSQL persists application data; backend/data only stores the local handover key by default. Optional online payments, phone OTP, browser push and live GPS/routes now have configurable integrations. KYC uploads remain pending. See [Connected integration setup](docs/connected-integrations.md) for provider configuration, testing and limitations.

### Optional older offline demo

To view the previous localStorage-only prototype without a backend in Windows PowerShell:

```powershell
$env:VITE_USE_MOCKS = "true"
npm.cmd run dev
```

Close that terminal or use `Remove-Item Env:VITE_USE_MOCKS` and restart the frontends to return to connected mode. The two modes do not share stored orders or accounts. Historical responsive QA guides below describe the optional prototype, not limitations of the new connected API.

## Shared design

All four apps import `@swad/ui/theme.css` and the shared components, so a colour or component change applies everywhere. Each app only sets its page width and base font size in `src/index.css`.

## Pushing to Git

```bash
git init
git add .
git commit -m "SwadConnect connected platform"
git branch -M main
git remote add origin <your-repo-url>
git push -u origin main
```

`node_modules`, build output, `.env` files and Python caches are already in `.gitignore`.

## Adaptive mobile UI

See [mobile responsive QA and startup guide](docs/mobile-responsive-qa.md) for adaptive layouts, display size settings, viewport test coverage, and optional browser smoke tests.

## Customer locations and favourites

See [customer location and favourites setup](docs/customer-location-and-favourites.md) for nationwide address entry, optional Google Maps configuration, demo serviceability and storage limitations.

## Admin responsive redesign

See [Admin responsive redesign and QA guide](docs/admin-responsive-redesign.md) for screen-by-screen changes, run instructions and the optional browser regression tests.

## Rider responsive redesign

See [Rider responsive redesign and QA guide](docs/rider-responsive-redesign.md)
for all six redesigned screens, delivery workflow, startup instructions and
optional browser regression tests.

## Restaurant Partner responsive redesign

See [Restaurant Partner responsive redesign and QA guide](docs/partner-responsive-redesign.md)
for all 11 redesigned screens, the menu CSV template and preview, startup
instructions, limitations and optional browser regression tests.

## Customer responsive redesign

See [Customer responsive redesign and QA guide](docs/customer-responsive-redesign.md)
for all eight screens, compact location-aware discovery, mobile checkout, display
settings, run instructions, limitations and the customer browser regression suite.

## Customer marketplace redesign

See [Customer marketplace redesign](docs/customer-marketplace-redesign.md) for the updated discovery experience, visual assets, source changes, and verification.

## Customer discovery refinement
See [Customer discovery refinement](docs/customer-discovery-refinement.md)
for the single shared food search, compact navigation and updated marketplace
discovery layout.

### Customer premium redesign

All customer routes and dialogs now use a consistent, customer-only premium design layer. Existing ordering and account functionality remain in place. See [Customer premium redesign](docs/customer-premium-redesign.md) for the screen-by-screen changes, modified files, testing instructions and demo limitations.

## UI feature expansion
Open Customer → Account → More services, Partner → Business tools, Rider → Rider tools, or Admin → Platform tools. The feature hubs add new workflow previews, live-data views and CSV summaries without changing backend contracts. See [UI feature completion](docs/ui-feature-completion.md) for the detailed inventory, integration gaps and verification instructions.

## Current integration update

Start with [connected integration guide](docs/connected-integrations.md). It supersedes older integration limitation sections and describes which forms apply real business actions versus submit review requests. Use test credentials only until provider and production readiness checks are complete.

## PostgreSQL migration

The active connected backend is PostgreSQL-only. See [PostgreSQL setup and migration](docs/postgresql-migration.md) for installation, existing SQLite data migration, test results and scale limitations. The SQLite import program is offline-only; there is no hidden SQLite fallback.

## Phase 4 — Customer operational workflows

See [customer operations and upgrade guide](docs/phase4-customer-operations.md). This increment adds optional phone-verified signup, current-menu reorder validation, structured pre-acceptance cancellation, stored-order summaries and refund status, paginated support cases, password/session controls and durable account-deletion request intake. Migration 007 applies automatically. Keep the existing PostgreSQL database, backend .env and matching handover key. Separate customer Android debug builds can be generated with the existing mobile scripts. Existing provider configurations are still required; production privacy deletion, statutory invoicing, external provider verification and launch gates remain open.

## Phase 4 — Restaurant Partner operational workflows

See [partner operations and upgrade guide](docs/phase4-partner-operations.md). This
increment preserves the Phase 4 customer workflows and adds outlet-scoped
acceptance deadlines, preparation updates, optional two-sided pickup
confirmation, pilot private business-document review, linked support tickets
and paginated settlement history. Migration 008 is additive and applied at
backend startup. Default policies preserve existing orders. Run the
background worker before enabling automatic acceptance deadlines. Provider
onboarding, staff account permissions and production-grade document handling
remain separate launch work.

## Phase 4 — Rider operational workflows

See [rider operations and upgrade guide](docs/phase4-rider-operations.md).
Migration 009 adds rider verification requests, pre-pickup release cases,
order-linked support, delivery updates, availability history and notification
indexes. Earnings and cash ledger records are derived from existing immutable
order/pay and admin-recorded settlement data. The rider verification process is
offline review only, not online KYC. Release approval is blocked after pickup;
the existing customer delivery code remains required. The customer and partner
Phase 4 implementation is preserved.

## Phase 4 — Admin operational workflows

This increment continues the Phase 4 Rider baseline. Connected operational
dashboard, dispatch, order exception cases, guarded delivery-code reissue,
verified non-delivery cancellation, payment/refund review, delivered-order
settlements, verification/privacy queues, reports, audit and job monitoring.
Apply additive migration 010 automatically at backend startup; preserve your
existing PostgreSQL configuration and handover key. See
[Phase 4 Admin implementation and Windows upgrade guide](docs/phase4-admin-operations.md).
