> **Current PostgreSQL release:** For database setup and existing-data import, first read [PostgreSQL migration](postgresql-migration.md). Other external service instructions below remain applicable.

# SwadConnect — connected feature and integration update

This release extends the latest four-app responsive React/Vite UI and the active FastAPI/PostgreSQL backend. It is a development integration, not a production-ready commercial delivery platform. Existing password accounts, COD checkout, restaurant approvals, menu, address, favourites, order stages, delivery handover code, tickets and settlement records remain supported.

## 1. Run the upgraded project on Windows

Extract the ZIP to a new folder. Open the inner `swadconnect` directory containing `package.json` and `backend`. If upgrading, stop the previous backend first. Back up the existing SQLite database and its **matching** `.handover.key` (or retain your configured `SWAD_HANDOVER_SECRET`); the key is required to keep existing delivery codes valid. Do not replace existing production data with sample data. Use the [PostgreSQL migration guide](postgresql-migration.md) to copy the SQLite data into an empty PostgreSQL database. The new database uses versioned schema migrations. Never copy a database while writes are active.

Backend terminal:

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
Copy-Item .env.example .env
# Configure SWAD_DATABASE_URL first; see postgresql-migration.md.
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000 --env-file .env
```

If you already have an admin account in the copied database, use it. For a **new empty database only**, stop the server and provision a new one (password entered privately at the prompt):

```powershell
.\.venv\Scripts\python.exe -m app.connected.cli admin --email admin@example.com
```

Frontend terminal, from root:
```powershell
npm.cmd install
npm.cmd run dev
```

| App | URL |
| --- | --- |
| Admin | http://localhost:5181 |
| Restaurant partner | http://localhost:5182 |
| Rider | http://localhost:5183 |
| Customer | http://localhost:5184 |
| Swagger API | http://127.0.0.1:8000/docs |
| Provider configuration flags | http://127.0.0.1:8000/api/v1/integrations/status |

Sign in within each app to get a role-scoped session. In Swagger, use POST /api/v1/auth/login, copy the access_token and click **Authorize**; enter only the token (the Swagger client adds Bearer). Tokens are session credentials, never share them. Admin, partner, rider and customer accounts remain independent. External keys are optional. Without them password login, in-app notifications, COD and user-approved browser GPS updates still work.

## 2. What is connected now

- 53 tool detail screens across four apps (the previous 52 plus admin feature-request review). The 43 existing form contracts now have role-scoped validation and persistence. Users see submitted vs applied vs reviewed status and their request history; admin can review/reject submitted requests. A reviewed request is **not** an executed financial or operational transaction.
- Actual stock quantities and low-stock thresholds, enforced by checkout; zero-stock dishes are excluded from the customer catalogue. Cancellation/rejection before kitchen acceptance returns the reservation. After kitchen acceptance, manual stock reconciliation is needed. Restocking is manual.
- Platform coupons: percentage, fixed amount, free delivery; date range, minimum, audience and redemption limits are checked by the server. Admin can enable/disable coupons.
- Saved address label/locality/PIN editing, preferences for diet, payment and notifications, selected alert preferences. Diet/payment preferences persist but do not automatically change all discovery or checkout rules. No saved card or bank account data. Customer order-status and partner new-order/low-stock preferences affect optional push, not the essential in-app inbox. Other preferences are recorded for future integration.
- Support and refund review requests create real support tickets. Admin current/past-dated in-app announcements can publish to a selected group, maximum 1,000 accounts per request; future and other-channel campaigns are review requests only.
- Payment ledger, verified online checkout, admin full refund of canceled/rejected or captured-without-order payments. No payment happens solely from a browser claim.
- Phone verification, OTP sign-in and password recovery for verified numbers; authenticated enrollment requires the current account password. Delivery handover code remains distinct from SMS OTP.
- Customer/admin live tracking panel, consent-based rider foreground GPS, Google route estimates and map if configured. Partner kitchen pin can be entered manually, from device GPS or optional Google geocoding.
- Notification inbox, read status, optional browser push, and an outbox worker.

## 3. Google Maps Platform

In your own Google Cloud project, enable billing and Maps JavaScript API, Places API (New), Geocoding API, and Routes API. Make two restricted API keys:

- Browser key restricted to authorized HTTP referrers (local development apps and production domains) and the browser APIs. Set `VITE_GOOGLE_MAPS_API_KEY` in each relevant app's .env.local or the frontend PowerShell terminal before running Vite:

```powershell
$env:VITE_GOOGLE_MAPS_API_KEY = 'YOUR_BROWSER_RESTRICTED_KEY'
npm.cmd run dev
```

- Backend key restricted to Routes API and your server egress IPs where supported. Add `GOOGLE_MAPS_SERVER_KEY=...` to backend/.env and restart.

Google address search is optional; no full India address dataset is bundled. GPS, manual entry and sample locality directory remain available. The platform's serviceability is determined by approved/accepting kitchens and locality/radius rules. Nearest-first restaurant discovery uses straight-line distance, not road distance. The route panel estimates the current leg (rider -> kitchen, then rider -> customer) with Google Routes. Correct pins are required. Rider consent, secure context (HTTPS or localhost), fresh coordinates and browser foreground are required. Updates may be throttled; missing/stale GPS is shown honestly. Location is accessible only by the owning customer, assigned rider and admin; it is cleared on completed/canceled deliveries.

## 4. Razorpay (India)

Use your Razorpay merchant TEST account initially, enable your supported payment methods and automatic capture. Set these on the backend only:

```dotenv
RAZORPAY_KEY_ID=rzp_test_...
RAZORPAY_KEY_SECRET=...
RAZORPAY_WEBHOOK_SECRET=...
```

The backend's order-intent response returns only the public key ID. Configure the gateway's webhook endpoint to a reachable HTTPS URL: `https://your-api-domain/api/v1/payments/webhook` and events payment.captured, refund.processed, refund.failed. Localhost is not reachable by Razorpay; a development HTTPS tunnel or deployed sandbox is necessary for real webhook testing. Use provider test credentials, never enter genuine card or UPI PIN in a development test.

Server creates an order intent from server-priced cart in paise, verifies HMAC response and fetches the payment from Razorpay to require captured status, matching order ID, amount and currency. Only then can an online food order be created; the original order lifecycle begins. Prepaid deliveries do not collect COD. Capture with changed cart/stock/price is flagged for review instead of creating a mismatched order. Payment history can reconcile lost callbacks and prevent repeating the same checkout. An unresolved creation/refund requires dashboard reconciliation; do not blindly retry. Admin can confirm full refund after cancellation/rejection or captured-without-order mismatch. No partial refund or automated reconciliation after unknown refund submission. Merchant onboarding, taxes, settlement/payout automation, fraud and payment security review remain necessary.

References: https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/integration-steps/ and https://razorpay.com/docs/webhooks/

## 5. Twilio Verify (SMS OTP)

In your own Twilio account create a Verify Service and configure India SMS/recipient availability and applicable regulations/registration. In backend/.env set:

```dotenv
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_VERIFY_SERVICE_SID=VA...
```

Restart the backend. Sign in using the existing password, then open Account security, enter a phone number with country code (Indian mobile numbers are normalized), re-enter your password and confirm the provider-issued code. The same verified number can use OTP sign in or password recovery in the corresponding app. A verified number is unique across accounts in this build; it must be enrolled by the account owner. OTP challenges are expiring, single-use and rate-limited. No OTP or passwords are logged or stored as plaintext. Password reset revokes old sessions and device registration. This is not phone-only signup or a production identity-proofing service. Twilio trial limits and commercial SMS rules apply; test with your own authorized phone numbers.

Reference: https://www.twilio.com/docs/verify/api/verification and https://www.twilio.com/docs/verify/api/verification-check

## 6. Firebase Cloud Messaging

In your own Firebase project, create a web app, enable Cloud Messaging and create Web Push VAPID public key. The web config is public but the service account is private. Use the minimum required IAM role for messaging; store the credential JSON outside the repo. Set backend .env values:

```dotenv
FIREBASE_PROJECT_ID=...
GOOGLE_APPLICATION_CREDENTIALS=C:/private/firebase-service-account.json
FIREBASE_WEB_API_KEY=...
FIREBASE_AUTH_DOMAIN=...
FIREBASE_MESSAGING_SENDER_ID=...
FIREBASE_WEB_APP_ID=...
FIREBASE_VAPID_PUBLIC_KEY=...
```

In a third terminal (backend directory) install the optional dependency and run the push worker:

```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements-integrations.txt
.\.venv\Scripts\python.exe -m app.connected.push_worker
```

The worker reads backend/.env. It must point at the same database as the API. It sends generic update alerts (no private address or order info) to enrolled, unexpired-session devices. In each app open Notifications and enable browser push after granting permission. The API must be proxied same-origin to serve its worker; supported secure browser required. In-app updates work independently. At-least-once push delivery can produce duplicate alerts after a crash. Push works while the app is open through the in-app poll; browser OS-level alerts depend on supported platforms, permissions and deployment. SMS here is for OTP only, not general transactional or marketing SMS. Email not configured. Native background push/GPS not implemented.

References: https://firebase.google.com/docs/cloud-messaging/js/client and https://firebase.google.com/docs/cloud-messaging/send/v1-api

## 7. New/expanded API groups

All routes under /api/v1. Swagger provides complete generated request shapes. Use authenticated token except status/OTP start/verify and signed webhook as appropriate.

| Operation | Method & path |
|---|---|
| Provider status | GET /integrations/status |
| Verified phone | GET /auth/phone |
| Start / check OTP | POST /auth/otp/start, POST /auth/otp/verify |
| Feature schema availability | GET /{role}/features |
| Feature form submission | POST /{role}/features/{module} |
| Feature history | GET /{role}/features/requests |
| Admin request review | GET /admin/feature-review, POST /admin/feature-review/{request_id} |
| Coupon list / enable | GET /admin/coupons, POST /admin/coupons/{code} |
| Online checkout intent | POST /customer/payments/intents |
| Verify/reconcile | POST /customer/payments/{payment_id}/verify, /reconcile |
| Payment history | GET /customer/payments, /admin/payments |
| Admin full refund | POST /admin/payments/{payment_id}/refund |
| Gateway webhook | POST /payments/webhook |
| Location share/stop | POST /rider/location, /rider/location/{order_id}/stop |
| Tracking and ETA | GET /tracking/{order_id}, /tracking/{order_id}/route |
| Inbox and read | GET /notifications, POST /notifications/read |
| Register/remove device | POST /notifications/devices, /notifications/devices/remove |
| Service worker | GET /notifications/firebase-sw.js |

Existing APIs under /customer, /partner, /rider and /admin still operate with server-side auth and validation.

## 8. What remains before commercialization

The UI forms for scheduled/group ordering, real wallet or rewards ledger, memberships, KYC uploads, staff invitations and granular roles, secure restaurant pickup verification, masked communication/live chat, automated banking and payouts, dynamic pricing, advanced analytics/risk, full geospatial service-zone polygons, content publishing/ranking, scheduled campaigns, multilingual content and automated support are not yet complete business engines. Many now record validated administrative requests rather than pretend the actual service ran. Existing operational screens and the connected review queue clearly distinguish direct actions from requests. No uploaded KYC, payment or bank credentials belong in generic request fields.

PostgreSQL is now the active backend database. Production still needs capacity planning, reliable jobs and webhook reconciliation, backups, observability, provider merchant/compliance verification, API auth/security review, stronger rate limiting and role separation, privacy/retention, HTTPS and mobile platform testing. The apps are responsive web apps; native Android/iOS background tracking is not implemented.

## 9. Verification and file changes

Run:
```powershell
npm.cmd run typecheck
npm.cmd run build
node scripts/feature_render_smoke.mjs
cd backend
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

The tests now run against a temporary schema in a real PostgreSQL test database; set SWAD_TEST_DATABASE_URL. The integration tests mock provider adapters; no real payments, verification SMS, Google requests or push messages are sent. The original end-to-end order test remains in place. Node route rendering tests check all 53 feature pages plus indexes/unknown routes in demo and connected modes (122 route checks). Browser-level layout and live provider tests still required; Chromium could not start in the execution environment.

Implementation file details: see CHANGES-integrations.txt bundled at the root, generated by comparing this release to the previous All-Apps-UI-Feature-Expansion archive.
