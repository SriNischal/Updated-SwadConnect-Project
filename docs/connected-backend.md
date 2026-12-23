> **Historical guide:** The connected backend has since migrated from SQLite to PostgreSQL. See [PostgreSQL setup and migration](postgresql-migration.md) for current database instructions; do not follow historical SQLite setup steps below.

> **Integration update:** This is the original connected-backend guide. For current online payment, OTP, notification, GPS, API and feature coverage, see [connected integration setup](connected-integrations.md). Its configuration and limitations supersede historical statements below.

# SwadConnect: four-app connected backend

## What was built

The previous artifact contained a responsive four-app UI and an inactive FastAPI/SQLAlchemy API scaffold. This release activates a single FastAPI service, with a SQLite development database and common authentication. All four app layouts remain in place, including the premium customer UI. Connected mode is selected by default; the previous demo remains available explicitly.

### Cross-application workflow

1. **Partner onboarding:** Open the partner app (5182), register an account and a restaurant. Open Restaurant profile, fill the name, cuisine, street, city, area, PIN, optional accurate coordinates, and licence reference. Save the profile. Multiple kitchens can be registered and switched from the restaurant selector. An account can only edit its own kitchens.
2. **Menu:** Add dishes or import a CSV, assign sections, prices, descriptions, dietary classification, variants, optional add-ons, photo and nutrition information. Changing availability or deleting a dish changes the shared catalogue. Customers see only available items in approved accepting kitchens.
3. **Admin:** Sign in at 5181 with the admin account created by the CLI. In Restaurants, find the pending kitchen, independently review the licence offline, click Mark reviewed, then Approve. The partner can now switch to Accepting orders. Material business identity/address changes trigger renewed review. Suspension hides the kitchen and blocks new orders.
4. **Customer:** Register at 5184, choose the delivery location and save an address. With accurate pins, kitchens in the delivery radius sort by straight-line distance; otherwise same-locality matching is used. Food suggestions, favourites, meals under ₹199 and protein collections use the shared available catalogue. Select food, review the server bill and pay on delivery. Checkout does not trust a price, discount or total supplied by the browser.
5. **Partner orders:** New orders appear in the partner's New queue. Accept with prep time, then use the In the kitchen tab to mark Ready. Admin sees the same order ID and timeline. A successful mutation updates the current app immediately; other apps refresh within the three-second polling interval under normal local conditions.
6. **Rider:** Register at 5183, complete profile with the restaurant's city, and have admin review/verify the rider offline. Go online. An eligible rider can accept requests, or admin can assign an eligible verified online rider. The backend prevents two riders accepting one order and prevents multiple active deliveries per rider. Reach restaurant, pick up when the kitchen marks Ready, reach customer, enter the four-digit customer handover code. Wrong codes do not complete delivery; the server checks them and applies a retry limit. The rider never receives the code from the API.
7. **Completion:** The same order appears delivered in customer, partner, admin and rider screens. Customer can review the delivered order; partner can reply. Earnings, COD cash due and per-delivery settlement amounts derive from stored order data. Admin records actual offline cash collection or external payout references; the software never initiates a transfer. Customer, partner and rider support tickets go to admin; replies and resolutions sync back.
8. **Other connections:** Restaurant offers, saved customer addresses and favourites, notifications, rider shifts, admin block/suspend operations, platform pricing/radius/service areas, logs, staff contacts and ad drafts are persisted. Opening hours are informative; dish serving windows and kitchen accepting/day-off status constrain available items.

## Architecture and modules

- `backend/app/main.py`: app factory, startup schema initialization and CORS.
- `backend/app/connected/db.py`: tables, schema upgrades, transaction helpers, notifications, audit logging.
- `backend/app/connected/security.py`: scrypt password hashing, random opaque tokens stored hashed server-side, role enforcement, expiry and logout.
- `backend/app/connected/domain.py`: catalogue, location, pricing, order projections, delivery code, role snapshots, settlements.
- `backend/app/connected/actions.py`: named validated role commands and allowed order transitions.
- `backend/app/connected/api.py`: FastAPI registration/login, discovery, quoting, orders, role state and command endpoints.
- `backend/app/connected/cli.py` and `seed.py`: local admin and optional sample data provisioning.
- `packages/shared/src/api/connected.ts`: authenticated transport, polling, serialized mutations and stale-response guard.
- `packages/ui/src/components/ConnectedGate.tsx`: responsive sign-in, role selection through separate apps, server connection feedback and restaurant selector.
- `apps/*/src/services/connected.ts`, `main.tsx`, `store/use*Store.ts`: live-mode integration for all four apps. Relevant page/component types and UI controls were updated. Existing mock stores still serve explicit demo mode.
- `backend/tests/test_connected.py`: isolated end-to-end API regression and authorization.
- `scripts/connected_browser_smoke.py`: Playwright live UI workflow against an isolated backend.

See backend/README.md for the exact database tables, route examples, startup commands and credentials setup. Open http://localhost:8000/docs while running the API for the generated OpenAPI reference.

## Local QA

The full API test verifies registration, isolation, roles, pending/approved restaurants, menu/stock, nutrition, offers, saved address and favourites, server price recalculation, rejection of tampered total and unsupported payment, checkout retry idempotency, cross-restaurant access denial, partner acceptance, rider verification, competing rider acceptance, invalid lifecycle transitions, incorrect code, correct code, COD cash accrual, delivered status across projections, customer ratings/partner reply, manual settlement records (duplicate refusal), ticket replies, suspension, logout, and persistence across application restart. Tests create their own temporary databases.

The live Chromium Playwright smoke test exercised the actual four frontends on width 390 (partner/customer/rider) and 1440 (admin), with separate browser accounts, through registration/login, restaurant detail entry, creation of a dish, approval, shopping, checkout, acceptance/ready, rider verification and handover, customer and admin delivery status. No real food order or payment was executed.

## Design choices and remaining work

SQLite is used for a straightforward single-machine development setup; no external service or credentials are required. It is not a production-scale PostgreSQL deployment. The old PostgreSQL models/migration scaffold is retained for reference but inactive. All roles use passwords for now; admin provisioning is restricted to CLI. No OTP or email verification, fine-grained admin rights, secure file storage, actual KYC/FSSAI verification, or production authentication/privacy/security audit has been configured. Licence and rider review is a human offline acknowledgment, not automated official verification.

The connected development build supports pay-on-delivery, not online charging/refunds. Wallet, memberships, donation collection, referral credits, scheduling, group orders, paid advertising, real GPS/route ETA, calls/chat and invoice download are intentionally not implemented as live external services. Cart and UI preferences are temporary client-side state (saved addresses, favourites and order history persist server-side). Server-calculated prices and state transitions are mandatory. Cash and payout records are not bank transfers. Client-entered nutrition and location pins must be verified before commercial use. Customer ratings are real submitted development ratings; seeded photos/catalogue are illustrative. Staff contact entries do not grant login rights. The sample seed is only for testing. Complete a production migration, load tests, backups, monitoring, legal/compliance review and Android/iOS verification before serving actual orders.


### Final verification results

- Backend end-to-end integration test passed on an isolated SQLite database, including concurrent assignment and authorization, with all health and four original pricing tests passing.
- Full monorepo TypeScript checking and production builds passed for admin, partner, rider and customer.
- Live Chromium four-app UI smoke passed, including actual restaurant detail, recommendation ordering and customer/admin delivery confirmation. Additional UI test registered a second kitchen and switched between the menus, confirming the two menus remained separate.
- Sample seed verification loaded 12 restaurants and 84 dishes into an isolated database.
- Explicit offline demo mode passed the previous customer functional regression suite at 390px light, 768px dark, 1440px light and 320px extra-large dark, plus quick-add/offer/menu and rating/cross-kitchen cart checks.
- Physical Android/iOS devices, Safari/Firefox, external service providers and production load were not tested. No real orders, official licence verification, external bank payment or real user records are included.

