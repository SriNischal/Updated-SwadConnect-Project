# SwadConnect – UI feature completion (UI-first phase)

## Scope
Base: the connected backend project. The existing React/Vite workspace, authentication, connected clients, SQLite schema, business actions and server contracts are retained. No new third-party service or backend implementation is claimed.

The update adds four discoverable feature hubs and 52 detail pages/routes. Each hub groups tools by intent, with a category filter, direct links to related working flows, shared responsive cards, forms, keyboard/focus states, and touch-sized controls. Existing customer discovery search is unchanged; no additional home-page search bar was added. Forms do not send browser drafts to the server or persist them. The Review draft dialog displays the intended values without processing a transaction, sending a message, modifying permissions, or submitting a business request. Use sample information only.

## Feature inventory
Legend: **Data** = reads actual app state (demo data in explicit demo mode), optionally exports a CSV from the current snapshot; **Preview** = UI available, integration pending. A Data + Preview page combines existing records with an additional non-persisted workflow.

### Customer – Account → More services
Base URL `/account/services` (port 5184).

| Route suffix | Feature | Status / backend gap |
|---|---|---|
| payments | Payment methods | Preview: gateway, secure tokenization |
| wallet | Wallet & transaction history | Data + Preview: real ledger and top-up pending |
| receipts | Order receipts | Data: CSV summary only, official invoice pending |
| refunds | Refunds & payment issues | Preview: gateway refund and status |
| schedule | Schedule a delivery | Preview: time-slot availability and booking |
| group | Group ordering | Preview: shared carts/invites/checkout |
| tracking | Live delivery tracking | Data + Preview: GPS, live routes and ETA |
| location | Manage delivery address | Data + Preview: address editing/validation |
| rewards | Membership & rewards | Data + Preview: subscriptions, referrals, ledger |
| notifications | Notification preferences | Data + Preview: push/SMS/email opt-ins |
| support-chat | Chat & call support | Preview: messaging/masked calls |
| security | Account & privacy | Preview: OTP, verification, reset, devices, deletion |
| diet | Food preferences | Preview: personalization, verified allergen data |

Contextual links in existing account menu, order history, checkout and order tracking. Existing favourites, saved address actions, location discovery, cart quoting and COD order flow remain unchanged.

### Restaurant Partner – Business tools
Base URL `/tools` (port 5182). Desktop sidebar and mobile More navigation.

| Route suffix | Feature | Status / backend gap |
|---|---|---|
| verification | Verification documents | Data + Preview: private document storage |
| service-area | Delivery area & hours | Data + Preview: geography and date-specific hours |
| inventory | Inventory & availability | Data + Preview: stock counts and thresholds |
| customizations | Menu options & nutrition | Preview: structured choices, allergen information |
| handover | Pickup & handover | Data + Preview: secure pickup verification |
| banking | Banking & payout setup | Preview: bank verification and payout provider |
| reports | Sales reports | Data: filter/export snapshot orders |
| campaigns | Promotion planner | Preview: targeted campaigns and ad billing |
| staff-access | Staff access & roles | Data + Preview: authenticated staff permissions |
| alerts | Alert preferences | Preview: push notification and device preferences |

### Rider – Rider tools
Base URL `/tools` (port 5183). Desktop sidebar and mobile More navigation.

| Route suffix | Feature | Status / backend gap |
|---|---|---|
| navigation | Navigation & route | Data + Preview: routes/GPS/map |
| proof | Delivery confirmation | Preview: secure pickup/proof attachment |
| communication | Contact & chat | Preview: masked calls and chat |
| cash | Cash deposit & reconciliation | Data + Preview: verified deposits |
| payout | Bank verification & payouts | Preview: bank account verification/payout status |
| performance | Delivery performance | Data: current history and CSV export |
| documents | Vehicle & document verification | Data + Preview: secure uploads |
| safety | Safety & emergency | Preview only, explicitly **not** a live SOS service |
| alerts | Notification preferences | Preview: push/device preferences |

### Admin – Platform tools
Base URL `/tools` (port 5181). Desktop sidebar and mobile hamburger navigation.

| Route suffix | Feature | Status / backend gap |
|---|---|---|
| dispatch | Dispatch control | Data + Preview: automatic route-aware matching |
| zones | Cities & delivery zones | Data + Preview: create zones/polygon boundaries |
| pricing | Dynamic delivery pricing | Data + Preview: rule engine/zone rates |
| payments | Payment monitoring | Data + Preview: gateway transactions and reconciliation |
| refunds | Refund review | Preview: refund initiation/tracking |
| settlements | Settlement & payout batches | Data + Preview: verified payout automation |
| campaigns | Offers & campaigns | Preview: platform coupons/redemption limits |
| content | Customer app content | Preview: content publishing and location targeting |
| notifications | Notification campaigns | Preview: delivery/consent APIs |
| loyalty | Membership & loyalty | Preview: subscription/reward ledger |
| recommendations | Discovery & recommendations | Preview: search/ranking/recommendation service |
| verification | Verification queue | Data + Preview: document verification |
| risk | Risk & fraud review | Data + Preview: risk signals/manual case review |
| roles | Admin permissions | Data + Preview: server-side granular roles |
| reports | Operational reports | Data: current orders and CSV |
| audit | Audit & activity | Data: snapshot entries and CSV; complete retention pending |
| forecast | Demand & delivery planning | Data + Preview: demand forecasting/weather |
| support-automation | Support workflow rules | Data + Preview: chat/ticket routing |
| languages | Languages & localization | Preview: translation content management |
| integrations | Integration settings | Preview: secret management and provider health |

### Shared sign-in
New OTP and forgot-password preview dialogs in the existing connected authentication gate for all four roles. Real login/register/sign-out and admin CLI provisioning remain unchanged. Preview never sends an OTP or recovery link.

## Modified/added files
- Shared: `packages/ui/src/components/FeatureCenter.tsx` (new), `previewFields.ts` (new), `ConnectedGate.tsx`, `packages/ui/src/index.ts`, `packages/ui/src/styles/theme.css`.
- Customer: `apps/customer/src/App.tsx`, `components/Header.tsx`, `pages/Services.tsx` (new), `pages/Account.tsx`, `pages/Checkout.tsx`, `pages/Orders.tsx`, `pages/Track.tsx`, `premium.css`.
- Partner: `apps/partner/src/App.tsx`, `components/Layout.tsx`, `pages/BusinessTools.tsx` (new), `pages/Overview.tsx`, `pages/Menu.tsx`, `pages/Profile.tsx`, `pages/Payouts.tsx`.
- Rider: `apps/rider/src/App.tsx`, `components/Layout.tsx`, `pages/RiderTools.tsx` (new), `pages/Home.tsx`, `pages/Earnings.tsx`, `pages/Profile.tsx`.
- Admin: `apps/admin/src/App.tsx`, `components/Layout.tsx`, `pages/PlatformTools.tsx` (new), `pages/Orders.tsx`, `pages/Payouts.tsx`, `pages/Settings.tsx`.
- Tests: `scripts/feature_render_smoke.mjs` (new), `scripts/feature_ui_smoke.py` (new).
- Documentation: `README.md` and this file.

## Verification
- `npm run typecheck`: all four applications pass.
- `npm run build`: all four production builds pass.
- `node scripts/feature_render_smoke.mjs`: 60 render checks in demo mode and 60 in connected mode, covering 52 detail routes, the 4 hub routes and 4 unknown-module routes per mode. This validates Node rendering, not visual or browser behavior.
- `cd backend && python -m unittest discover -s tests -v`: the existing connected lifecycle integration test passes (registration, role ownership, restaurant approval, menu, quote integrity, orders, assignment, delivery, ratings, tickets, persistence).
- Browser smoke test included for 320, 390, 767, 768, 1024, 1440 and 1600px widths, interactive preview review/reset, category filters, CSV and overflow checks. Not executed successfully here: the local Chromium executable is unavailable; the remote browser could not reach local Vite. Visual layout, browser interactions and console verification remain pending. Do not consider this UI production-verified yet.

## Run and review
Keep the existing backend and database if already working. Copy updated `apps/` and `packages/` into the existing project (back up first); do not delete/replace `backend/data`, local `.env` files, database or handover secret. Alternatively extract the full ZIP to a separate project and follow `README.md` and `backend/README.md`. The archive excludes runtime data/secrets and dependencies.

1. Leave FastAPI running at http://127.0.0.1:8000 (or use instructions in backend README).
2. In PowerShell at the project root containing package.json:
   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```
3. Sign in with existing role accounts and open the feature hubs described above.
4. For an isolated UI-only sample run, use a new PowerShell terminal:
   ```powershell
   $env:VITE_USE_MOCKS = "true"
   npm.cmd run dev
   ```
   Stop that server before resuming connected mode; remove the variable with `Remove-Item Env:VITE_USE_MOCKS` in that terminal.
5. To run the browser smoke suite with Playwright and a working Chromium, install Python Playwright in a local test environment, install its browser (`python -m playwright install chromium`), start all demo-mode Vite applications, then run `python scripts/feature_ui_smoke.py`. On Linux a known system browser can be selected with `--chromium /path/to/chromium`.

## Next phase
Implement and test the secure server contracts for each preview, then replace the preview form submission with authenticated, validated API calls. Keep payment, identity, storage and account secrets server-side. Integrate maps, verification, push and payment services individually. No fake live payment, SOS, refunds, invitations, account operations or notification sends have been added.
