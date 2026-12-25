# SwadConnect — Phase 4 Rider operations and upgrade guide

## Scope
This increment is based on the Phase 4 Partner project. The four React/Vite apps,
Capacitor mobile source, FastAPI, PostgreSQL, Redis/PostGIS optional adapters,
Phase 3 cash receipt review and Phase 4 Customer/Partner workflows are preserved.
No working database, live account, real payment or external provider was changed.

Migration 009 is additive: rider_verification_requests, rider_release_requests,
rider_delivery_updates, rider_shift_sessions, the rider ticket retry key and
indexes. Existing rider eligibility/online state, orders, settlements and cash
are retained. New availability sessions are tracked from the next online session;
existing online time is not fabricated as tracked history.

## Operational workflows
| Screen | Actual behavior |
|---|---|
| Home | Current availability, verified eligibility status, existing assigned/available jobs, recent (rolling 24h/7d) performance; server-confirmed online/offline actions. |
| Deliveries → Delivery assistance | Current assigned-order state, kitchen readiness and ETA estimate, pickup confirmation, customer code retry lock, pickup/drop directions, standard customer notifications and issue links. No customer code is exposed. |
| Pre-pickup release | Rider requests release with reason and attests food has not been collected. Admin reviews current order, pickup state and note. Approved release removes rider assignment, clears stale location, prevents automatic or manual reassignment back to the same rider, and returns delivery to the available queue. The order, stock, payment and customer code remain intact. |
| Admin → Support | Review and approve/reject a pending rider release. If physical handover was confirmed or the order is collected/closed, approval fails. Pending release tickets cannot be resolved by generic Resolve action. |
| Help | Role-scoped and order-linked non-urgent support, paginated history, idempotent retry, status and admin response. Safety and emergency dialling are separate. |
| Profile → Verification | Submit a request for offline identity and vehicle review. No sensitive document image, Aadhaar number or bank account is accepted. Review includes current profile fingerprint, request status, review notes and an audit. |
| Admin → Riders → Review request | Explicit offline review decision, profile/version checks. Approval makes a pending rider eligible; approving a suspended rider's request does not automatically reinstate. Legacy offline button remains for verified compatible records. |
| Identity changes | Material name/city/vehicle/registration changes reset verified rider eligibility and stop availability until renewed review. During an assigned delivery such changes are blocked. Existing riders remain verified when unchanged. |
| Earnings | Actual immutable base, distance, peak, tip and completed delivery pay; IST period and paid/outstanding filters, paginated history, export of visible page. Recorded paid is external payment recorded by admin, not transfer. |
| Incentives | Actual peak pay and tips for delivered orders today (IST). No production performance bonus campaign is configured; removed connected demo's misleading bonus-earned claims. |
| Cash | Current COD cash balance, ledger of collections and admin-recorded remittances. Existing Phase 3 receipt submission, review and reconciliation retained. |
| Rider tools → Availability history | Start/end records and tracked IST-day online minutes; no payroll representation. |
| Rider tools → Notification inbox | Authenticated rider notifications including unread filter, read-one and read-all actions. Push delivery still depends on existing provider and device registration. |
| Safety / navigation | Direct emergency dialling and non-urgent support links; no monitored SOS service. Maps open external directions for assigned delivery, existing consent-based live GPS sharing remains. |

**Important:** An admin-approved pre-pickup release is a reassignment, not a cancellation,
refund, delivery closure or payment action. A release case cannot be approved after
physical handover/pickup. For a stuck order at customer, use support; there is no
force-deliver or customer-code bypass. Do not manipulate order rows directly.

## New APIs (prefix /api/v1)

| Method | Path |
|---|---|
| GET, POST | /rider/operations/verification |
| GET | /admin/rider-operations/{rider_id}/verification |
| POST | /admin/rider-operations/{rider_id}/verification/review |
| GET, POST | /rider/operations/tickets |
| GET | /rider/operations/orders/{order_id} |
| POST | /rider/operations/orders/{order_id}/updates |
| POST | /rider/operations/orders/{order_id}/release-request |
| GET | /admin/rider-operations/releases/{ticket_id} |
| POST | /admin/rider-operations/releases/{ticket_id}/review |
| GET | /rider/operations/earnings |
| GET | /rider/operations/cash |
| GET | /rider/operations/shifts |
| GET | /rider/operations/notifications |
| POST | /rider/operations/notifications/read |

Authorization: role is checked through existing bearer session; rider data is
limited to the authenticated user and assigned delivery. Review is admin-only.
Writes are serializable transactions. Release, verification and support requests
have retry keys, reviews check current status and scope, customer updates have a
two-minute per-order/rider cooldown. Notifications use existing preferences and
push queue. The tracking point is deleted on release.

Request examples (Swagger body fields):
- verification: ready_for_offline_review true, request_key (16–100 chars).
- verification review: request_id, decision approved/rejected, confirmed true, note.
- release: reason, not_collected true, request_key.
- release review: decision approved/rejected, confirmed true, note.
- order support: topic, optional order_id, message, request_key.
- updates: kind waiting_at_restaurant, delivery_delayed, or address_help (stage-gated).
- earnings: period today/week/month, payment paid/outstanding, limit, cursor.
- cash, shifts, notifications, tickets: limit and cursor; tickets status open/resolved;
  notifications status unread or omit.
- mark read: notification_id or all true, not both.
See Swagger on http://127.0.0.1:8000/docs for schemas.

## Safe upgrade on Windows

1. Stop the old apps and worker. Back up your existing PostgreSQL database,
   project, actual working backend/.env and current handover key. Extract the new
   ZIP into a different folder. Keep the same database, provider configuration,
   accounts and matching handover key. Do not regenerate the key or rerun SQLite
   migration. Do not commit secrets to Git.
2. In the inner swadconnect folder:

```powershell
npm.cmd ci
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

3. Copy your working backend/.env and matching handover key
   (default backend/data/swadconnect.handover.key or configured secret/file).
   Ensure PostgreSQL is running and the configured login can apply schema migrations.
   Start the backend in PowerShell from backend:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

Migration 009 applies automatically. Verify /health and /docs.

4. Run the worker in a separate terminal inside backend:

```powershell
.\.venv\Scripts\python.exe -m app.connected.task_worker
```

5. From the inner swadconnect folder, run each web app in a separate terminal:

```powershell
npm.cmd run dev:rider
npm.cmd run dev:admin
npm.cmd run dev:partner
npm.cmd run dev:customer
```

Rider http://localhost:5183, Admin http://localhost:5181, Partner
http://localhost:5182, Customer http://localhost:5184. Sign in with existing
role-specific accounts.

## Android debug APKs

The APK ZIP contains separate emulator and USB physical-device debug builds.
Both have app ID com.swadconnect.rider; only install one variant at a time.
Keep the backend running on port 8000.

From PowerShell inside extracted APK folder:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb install -r .\SwadConnect-rider-emulator-debug.apk
```

Emulator APK connects using http://10.0.2.2:8000/api/v1. USB APK uses reverse
forwarding to the development PC:

```powershell
& $adb devices
& $adb reverse tcp:8000 tcp:8000
& $adb install -r .\SwadConnect-rider-usb-debug.apk
```

For multiple devices specify adb -s DEVICE_SERIAL. If the old debug signing
certificate differs, an uninstall may be required (local app data cleared,
backend database unchanged). Re-add adb reverse after reconnecting the USB device.
Use approved native origins in backend/.env:
http://localhost, https://localhost, capacitor://localhost plus existing
web development origins; restart backend. See docs/mobile-apps.md.
From source, use npm.cmd run mobile:android -- rider emulator or rider usb.
Admin operational-review UI is included in web/source; rebuild admin APK when
needed. No signed iOS build or production signing is included.

## Read-only database checks (pgAdmin)
```sql
SELECT version, to_timestamp(applied_at / 1000.0) AS applied_at
FROM swad_schema_migrations ORDER BY version;
SELECT id, rider_id, status, submitted_at, reviewed_at
FROM rider_verification_requests ORDER BY id DESC LIMIT 30;
SELECT ticket_id, order_id, rider_id, status, created_at, reviewed_at
FROM rider_release_requests ORDER BY created_at DESC LIMIT 30;
SELECT id, order_id, rider_id, kind, at
FROM rider_delivery_updates ORDER BY id DESC LIMIT 30;
SELECT rider_id, mode, started_at, ended_at
FROM rider_shift_sessions ORDER BY id DESC LIMIT 30;
SELECT id, rider_id, status, rider_stage
FROM orders ORDER BY id DESC LIMIT 30;
SELECT id, rider_id, amount, kind, at
FROM cash_records ORDER BY id DESC LIMIT 30;
SELECT key, paid_at, reference FROM settlements
WHERE key LIKE 'd:%' ORDER BY paid_at DESC LIMIT 30;
```

No destructive SQL is necessary. Do not display password hashes, sessions, customer
codes or private user data in screenshots.

## Production and provider limitations
- Offline eligibility request is not official KYC. Need secure provider-backed
  identity/licence/RC/insurance verification, policy/consent and retention, no raw
  document uploads in this local pilot. Bank account verification and real payouts
  require provider onboarding.
- A release case requires a staffed operations reviewer. Collection and customer
  code exceptions after pickup require an audited admin dispute workflow, not
  a bypass. No real cash transfer or automatic deposit verification.
- Existing GPS and map adapters require configuration; external routing is not a
  guaranteed ETA. No native background location tracking or guaranteed push, masked
  calls, real-time chat, live emergency SOS dispatch, delivery proof media or
  automatic dispatch/route optimization.
- Actual incentive policy, campaign budgets and payout reconciliation need
  business rules and production approval. Current pay uses stored order terms.
- Production cloud, CI/CD, monitoring, backup/disaster recovery, compliance,
  security, full device/provider testing and capacity/load verification remain.
  No claim of 20-million-user capacity or production readiness.

See the separate implementation report for the exact regression, viewport and
Android package verification results.
