# SwadConnect — Phase 4 Restaurant Partner implementation

## Scope and architecture
This is an additive increment over the Phase 4 Customer project, not a replacement
of the working PostgreSQL database. React/Vite, the shared UI design system,
Capacitor Android/iOS source, FastAPI, PostgreSQL migrations/pooling, Redis
optional cache, existing customer/rider/admin business rules and provider adapters
remain intact. No real account, live database, real payment or external provider
was changed during development.

## New operational functionality

| Screen | Behavior |
|---|---|
| Orders → Kitchen tools | See order status, assigned rider, expected readiness, acceptance deadline, event history; report a 5–60 minute preparation delay with reason. Optimistic prep-time check prevents duplicate additive updates. |
| Orders → Kitchen policy | Configure 5–30 minute auto rejection of unaccepted new orders (disabled by default), optional two-sided pickup confirmation. Snapshotted per order; existing orders remain unaffected. The worker is required and processes bounded batches on its maintenance schedule. |
| Pickup and handover | Only after food is ready and assigned rider marks arrival can the partner confirm physical handover. The rider still confirms pickup, then uses the customer code for delivery. Admin cancellation is blocked after recorded physical handover. It is not a replacement for the delivery code. |
| Business tools → Verification documents | Pilot JPEG/PNG licence and business registration upload, status, current identity check, review note and version. Images are re-encoded and metadata removed. Private PostgreSQL storage; no catalogue/public URL. Only administrators can retrieve a submitted image; each retrieval and review is audited. Admin review of a document is distinct from restaurant approval. |
| Admin → Restaurants | Review documents in a modal, explicitly open images, approve/reject the current version with note. Existing offline licence review remains when no submitted FSSAI record exists. Uploads do not silently publish or suspend a restaurant. |
| Help | Outlet-scoped, optionally order-linked support cases, idempotent submission, paged history, open/resolved filters and admin reply. Admin support displays order and restaurant IDs. |
| Payouts / Sales reports | Server-calculated delivered-order totals and immutable commission/GST/net amounts; period (IST) and paid/outstanding filters; cursor pagination and current-page CSV. Paid means external settlement recorded by admin, not a transfer. |
| Banking and staff | Banking support request replaces simulated account setup; staff contacts do not confer sign-in rights. |

### Order lifecycle
Customer places → partner accepts with prep time → partner may extend prep time
→ rider assigned and arrives → partner marks ready → partner confirms handover
if configured → rider confirms pickup → rider reaches customer → existing
customer delivery code confirms delivery. An order-specific ticket can be raised
at any stage. For stuck orders, don't manually delete rows or bypass verification.
Use partner Help, admin Support and the existing authorized exception process.
An administrator cannot cancel collected orders under this implementation.

## New API endpoints (all under /api/v1)
Every partner request authenticates a partner account and verifies the selected
restaurant belongs to it. Orders must belong to that outlet. Admin endpoints
require administrator authentication. Review images are never included in list
responses. Request bodies are validated server-side.

| Method | Path |
|---|---|
| GET, POST | /partner/operations/{restaurant_id}/policy |
| GET | /partner/operations/{restaurant_id}/orders/{order_id} |
| POST | /partner/operations/{restaurant_id}/orders/{order_id}/delay |
| POST | /partner/operations/{restaurant_id}/orders/{order_id}/pickup-confirmation |
| GET, POST | /partner/operations/{restaurant_id}/tickets |
| GET, POST | /partner/operations/{restaurant_id}/documents |
| GET | /partner/operations/{restaurant_id}/settlements |
| GET | /admin/partner-operations/{restaurant_id}/documents |
| GET | /admin/partner-operations/{restaurant_id}/documents/{kind}/image?version=N |
| POST | /admin/partner-operations/{restaurant_id}/documents/{kind}/review |

Policy body: accept_timeout_minutes (0 disables, otherwise 5–30),
pickup_required (boolean). Delay body: expected_prep_minutes, additional_minutes,
reason. Pickup body: rider_id. Ticket body: topic, message, optional order_id,
request_key (reuse for retry). Image body: kind (fssai or business_registration),
image_base64. Review body: version, decision (approved or rejected), note.
Settlement filters: payment (paid/outstanding), period (today/week/month),
limit, cursor. See http://127.0.0.1:8000/docs for interactive API testing.

Migration 008 adds partner_operation_settings, partner_order_events,
restaurant_verification_documents, five order policy/confirmation fields,
a ticket idempotency key and indexes. Default values leave existing orders intact.
Acceptance expiry uses the established rejection event (stock release and
refund-required marker for captured online payments). The background worker
evaluates deadlines approximately each maintenance cycle (not a hard real-time SLA).
Before enabling at scale, monitor job backlog, database latency and queue retries.

## Windows local upgrade (keep existing database)

1. Stop the old backend, frontend processes and background worker. Back up your
   PostgreSQL database (pgAdmin Backup), existing project, backend/.env and
   existing handover key. Extract the new source ZIP to a separate folder.
2. From the inner swadconnect folder in PowerShell, install frontend dependencies:

```powershell
npm.cmd ci
cd backend
py -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
```

3. Copy your **working** backend/.env into the new backend directory. Keep the
   existing SWAD_DATABASE_URL and provider settings. Copy the matching existing
   handover key (backend/data/swadconnect.handover.key by default, or the
   configured file/secret). Do not overwrite or regenerate the key for existing
   orders. Do not copy secret files into Git. DB login must own or have the
   necessary DDL privileges on the existing schema; do not grant public access.

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

Migration 008 applies automatically. Backend health: http://127.0.0.1:8000/health.
API docs: http://127.0.0.1:8000/docs.

4. Open a second terminal inside backend to run the worker:

```powershell
.\.venv\Scripts\python.exe -m app.connected.task_worker
```

5. In separate PowerShell terminals from the inner swadconnect folder:

```powershell
npm.cmd run dev:partner
npm.cmd run dev:admin
npm.cmd run dev:rider
npm.cmd run dev:customer
```

Run each in its own terminal. Partner http://localhost:5182; admin
http://localhost:5181; rider http://localhost:5183; customer http://localhost:5184.
Sign in with your existing role-specific accounts. Test documents with sample or
redacted images, not live identity records.

## Android debug builds

Use emulator APK with standard Android Studio emulator and a running PC backend
(the APK API base is http://10.0.2.2:8000/api/v1). USB APK uses localhost through
ADB reverse. Both are debug-only QA builds, not Play Store releases.
If needed, set the local allowed CORS origin for the Android bridge as described
in docs/mobile-apps.md. From a PowerShell terminal in extracted APK folder:

```powershell
$adb = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
& $adb devices
& $adb install -r .\SwadConnect-partner-emulator-debug.apk
```

USB physical Android device with USB debugging:

```powershell
& $adb devices
& $adb reverse tcp:8000 tcp:8000
& $adb install -r .\SwadConnect-partner-usb-debug.apk
```

USB reverse must be set again when reconnecting. Select a device with adb -s
if more than one is connected. The same application ID means install one variant
at a time. If the previous debug APK has a different signing key, reinstalling
may require uninstalling the old debug app (which clears local app data, not
the backend database). iOS source is preserved; no signed iOS build provided.

To rebuild from project source (Android SDK and JDK as in docs/mobile-apps.md):

```powershell
npm.cmd run mobile:android -- partner emulator
npm.cmd run mobile:android -- partner usb
```

Rebuild admin and rider APKs for updated UI if needed with the same command
replacing partner by admin or rider. Previously installed customer builds
continue to use the existing API; pilot pickup enforcement is server-side.

## Read-only checks in pgAdmin
```sql
SELECT version, to_timestamp(applied_at / 1000.0) AS applied_at
FROM swad_schema_migrations ORDER BY version;
SELECT restaurant_id, accept_timeout_minutes, pickup_required
FROM partner_operation_settings ORDER BY restaurant_id;
SELECT id, restaurant_id, status, pickup_required, pickup_confirmed_at
FROM orders ORDER BY id DESC LIMIT 30;
SELECT order_id, kind, detail, to_timestamp(at / 1000.0) AS recorded_at
FROM partner_order_events ORDER BY id DESC LIMIT 30;
SELECT restaurant_id, kind, version, status, submitted_at, reviewed_at
FROM restaurant_verification_documents ORDER BY submitted_at DESC;
SELECT id, restaurant_id, order_id, subject, status
FROM tickets WHERE restaurant_id IS NOT NULL ORDER BY id DESC LIMIT 30;
SELECT key, paid_at, reference FROM settlements
WHERE key LIKE 'r:%' ORDER BY paid_at DESC LIMIT 30;
```
No destructive queries are required. Avoid selecting private document image bytes,
tokens or delivery secrets in shared screenshots.

## QA and known launch gates
The real PostgreSQL tests include timeout, stock restoration, legacy order
compatibility, tenant/role isolation, role-specific order actions, delayed prep,
dual pickup, actual customer-code delivery, recorded settlement and ticket reply,
document validation, authorization and current-version review. Run tests with
an expendable database configured by SWAD_TEST_DATABASE_URL (isolated test
schemas); do not use the live database. See the separate implementation report
for exact build, test and browser results.

This is a local/pilot implementation, not production-ready compliance or
20-million-user capacity evidence. Pending: FSSAI government verification,
production encrypted object storage, access retention/deletion policies,
malware scanning, document KYC/legal approval; bank onboarding and real payout
provider; independent staff invitations and least-privilege roles; outlet
service polygons or special opening hours; structured customization/allergen
data; paid/ad-targeted marketing; native background push delivery and
notification reliability; masked calls/chat; audited exceptional delivery
resolution/refund operations; production cloud, CI/CD, monitoring, backups,
disaster recovery, load and penetration tests. Existing provider adapters still
require real credentials and end-to-end provider sandbox testing.
