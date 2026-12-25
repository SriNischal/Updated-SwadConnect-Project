# SwadConnect — Phase 4 Admin operations
**Pilot/local QA increment · 25 December 2026**

This is an additive update to the Phase 4 Rider project, not a new disconnected app. All four apps use the same FastAPI/PostgreSQL backend. Customer, restaurant partner and rider source remain unchanged; their existing APIs continue to work.

## What changed
| Screen | Connected implementation |
|---|---|
| Operations dashboard | Today, last 7 or last 30 calendar days in IST; creation-based order counts, cancellation rate, delivery-date order value and stored pre-GST commission, verified online riders, daily order activity, live exception/dispatch/onboarding/support/refund/COD/privacy/job queues. Queue counts are current, not limited to reporting period; some queues overlap. |
| Orders | Search, existing paginated listing, assignments and tracking. Ordinary cancellation waits for backend confirmation and cannot cancel collected orders. New Exception case action. |
| Dispatch | Paginated unassigned accepted/ready orders with city, status, time and link to existing eligible rider assignment. Manual assignment; no route optimization. |
| Exception cases | Persistent open/reviewed history, idempotent creation, one pending case per order, decision note, one reissue per order, controlled verified non-delivery cancellation, close without action. |
| Payments / refunds | Actual server intent records, keyset pagination, exact order/payment lookup, status and eligibility. Explicit full refund uses existing provider-verified API; no fake refund form or duplicate submission after uncertainty. |
| Payouts / settlements | Per-delivered-order restaurant/rider records, paid/outstanding filters, immutable rate terms, current-page CSV, external reference modal. No funds move from this screen. |
| Verification | Pending restaurant document, rider verification and pre-pickup release queues. Reuses established review modals and server restrictions. |
| Privacy | Read-only request and linked support-ticket tracking; no automated account deletion. |
| Operational reports | Period-filtered order records with current-page CSV; not tax statements. |
| Audit | Period/search-filtered history with actor ID, role, timestamp, action; current-page CSV with formula-prefix escaping. |
| System monitoring | Current background-job status counts, latest 25 jobs and explicit retry for dead maintenance jobs only. |
| Responsive UI | Existing brand and navigation preserved; flexible filters, touch-friendly buttons, stacked mobile forms, responsive table cards, clear loading/error states and confirmation dialogs. |

All old tools remain accessible. Advanced tools that still depend on external systems or product decisions remain marked as preview/request workflows. Connected mode replaces the operational previews listed above; mock mode retains its existing sample screens.

## Safe delivery exception workflow
1. Open Orders, find the order ID and select **Exception case**. Open a delivery-code case, verified non-delivery investigation, or other exception. Use non-sensitive evidence notes only.
2. For delivery-code recovery, the rider must be assigned, the order must be picked up and the rider must be at the customer. The operator must verify the customer using an authorized support procedure and document that verification.
3. Select **Reissue customer delivery code once** and confirm. The backend invalidates the previous code, resets retry state, writes an order event and audit activity, and notifies customer and rider. The authenticated customer refreshes the order view and uses the new code at physical delivery. The admin and rider cannot retrieve it through the case APIs. The rider must still pass the existing delivery-code validation. Never ask a customer to send the code remotely.
4. If the order really was **not delivered** after collection, open a non-delivery case (first close a previous pending case without action if necessary). Confirm physical non-delivery with evidence, that the customer was informed, and for cash on delivery that no money remains collected. Confirm cancellation. This ends the order without claiming delivery, restocking prepared food, creating delivery earnings or collecting COD. Online captured payment enters refund review. A refund is a separate decision.
5. If there is not enough evidence, keep the case pending or close without modifying the order. Never delete order rows or manually set delivered in pgAdmin. Completed/closed orders cannot be reissued or cancelled through this workflow.

The identity and physical investigation confirmations are admin attestations, not automated proof. Before public launch require support SOPs, independent/maker-checker authorization for sensitive decisions, separate finance permissions and escalation policies for compensation and disputes. These are not yet implemented.

## Backend endpoints
All new paths use prefix `/api/v1/admin/operations` and an admin bearer session.
| Method | Path | Main inputs |
|---|---|---|
| GET | /dashboard | period=today/week/month |
| GET | /dispatch | limit, cursor |
| GET | /cases | status, order_id, limit, cursor |
| POST | /cases | order_id, category, note, request_key |
| GET | /cases/{case_id} | case reference |
| POST | /cases/{case_id}/review | decision, note, attestation flags |
| GET | /payments | status (review includes refund/capture exceptions), q exact, limit, cursor |
| GET | /settlements | payee=restaurant/rider, status, q exact order ID, limit, cursor |
| GET | /audit | period, q, limit, cursor |
| GET | /privacy | status, limit, cursor |
| GET | /reports | period, limit, cursor |
| GET | /reviews | kind=documents/riders/releases, limit, cursor |

The existing full-refund `POST /api/v1/admin/payments/{payment_id}/refund`, admin commands (markPaid, assignRider, cancelOrder), review routes, job status/retry, and cash reconciliation remain authoritative. Source has no external provider secrets. Pagination defaults to 25 and caps at 100; ledger cursor uses creation timestamp and ID. Dashboard aggregates still query PostgreSQL; production volumes need benchmarked index/query plans and potentially materialized aggregates/analytics. Case list uses bounded per-record eligibility lookups. Existing preview tools retain their compatibility reads; not all old endpoints are paginated.

## Database
Migration `010_admin_operations.sql` creates `admin_order_cases`, foreign keys, unique pending-case/reissue indexes, queue and period indexes, and an admin realtime event trigger. It does not drop or overwrite existing data. Existing delivery/payment/order events and audit log are used. Ordinary settlement recording now validates by indexed order ID instead of constructing the full settlement history.

## Windows upgrade on your existing PostgreSQL database
1. Stop the old backend/apps. Back up the PostgreSQL database with pgAdmin Backup and preserve your original `backend/.env` and the configured handover key (default `backend/data/swadconnect.handover.key` or file/secret configured in the environment). Never disclose the key. Keep a backup of the old project.
2. Extract this archive to a new directory. In the inner `swadconnect` directory, copy your **own previous** backend .env and, if using the default file, persistent handover key into the corresponding paths. If using a configured key file or environment secret keep that same configuration. Do not overwrite old data, reset user accounts, import SQLite again, or change the key. The DB role used for migrations must own the relevant tables or have appropriate DDL privileges.
3. Use PowerShell from the inner project folder:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Do not copy .env.example over your working .env. Startup executes pending migrations once. On an existing installation, use your existing admin credentials; no reseeding required. Access http://127.0.0.1:8000/docs and http://127.0.0.1:8000/health. If running behind a different hostname/port adapt the frontend API configuration and backend CORS accordingly.

4. In a second PowerShell window from the project root:

```powershell
npm.cmd ci
npm.cmd run dev:admin
```

Open http://localhost:5181. Run all four together with `npm.cmd run dev` (admin 5181, partner 5182, rider 5183, customer 5184). Keep previous rider/partner/customer APKs if desired; they still connect to the upgraded backend.

5. Verify the migration in pgAdmin's Query Tool while connected to the correct database:

```sql
SELECT version, applied_at FROM swad_schema_migrations ORDER BY version;
SELECT id, order_id, category, status, created_at, reviewed_at
FROM admin_order_cases ORDER BY id DESC LIMIT 25;
```

Version 10 should exist. Read-only queries suffice; use the app to modify orders.

## Android QA
Unzip the separate Admin APK package. Two debug APKs share app ID `com.swadconnect.admin`; install one at a time. They are Capacitor-wrapped web UI, not Kotlin/Swift native UI rebuilds. They require the updated backend.

In PowerShell from the APK extraction directory:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
# Android Studio emulator (backend on the same PC):
& $adb install -r ".\SwadConnect-admin-emulator-debug.apk"
# Or USB-connected Android phone with USB debugging approved:
& $adb reverse tcp:8000 tcp:8000
& $adb install -r ".\SwadConnect-admin-usb-debug.apk"
```

Use the emulator APK for 10.0.2.2; use USB APK with reverse forwarding for 127.0.0.1. Start the backend first. If there are multiple devices add `-s SERIAL` after the adb command. If signature conflict occurs with a previous build, uninstalling clears local app data; only do it if okay to sign in again. Server data is unaffected. If your SDK is located elsewhere adjust the adb path. No plaintext HTTP debug builds should be released publicly. For mobile publishing use trusted HTTPS, release signing, Play Store/App Store review and device testing.

## Implementation limitations and next steps
- All current admins have the existing admin role. Granular RBAC, MFA enforcement, independent approvals and secure admin provisioning/retention are launch requirements.
- Provider-backed refunds require test then production gateway credentials and reconciliation; no partial refunds or automated bank settlements. No real funds were transferred in QA.
- Manual verification and review workflows are pilot-only; secure identity/KYC storage, automated verification and compliant privacy deletion/retention are pending.
- Automatic dispatch, fraud models, compensation/merchant dispute accounting, automation of promotions/content/localization, reporting warehouse and external integration hardening remain separate work.
- Redis/PostGIS optional integration tests, 20-million-user capacity validation, production infrastructure, deployment/CI/CD, security/load testing, monitoring/DR and release-signing/device acceptance remain pending.

## Verification results
- All four TypeScript checks and Vite production builds passed (existing customer bundle-size warning).
- Real disposable PostgreSQL regression: **96 passed, 3 skipped**, including four new admin tests. Two Redis cases and one PostGIS case were skipped because optional service configuration was unavailable; two dependency deprecation warnings.
- New tests include old-code rejection/new-code completion, one-time reissue, admin authorization, COD non-delivery attestation and unchanged cash/stock, real settlement filters and duplicate rejection, keyset payment browsing, and online cancellation queued for a **mocked** provider refund with duplicate rejection.
- Connected Chromium web QA: 21 routes at each 320, 390, 768, and 1440px = **84 route/viewport checks**; no document-level overflow, page exceptions, or failed API responses in the completed run. Actual browser login, case create/reissue and record external settlement succeeded against isolated test DB. This is targeted smoke/regression coverage, not exhaustive manual or accessibility testing.
- Android emulator and USB debug APKs built, verified by apksigner, package ID and archive CRC checked, and correct embedded API origins verified. Physical/emulator installation, iOS Xcode runtime and release signing not performed here.
