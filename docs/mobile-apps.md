# SwadConnect — Android and iPhone mobile QA

**24 December 2026 | Based on Phase 3 connected business workflows**

## Purpose

This release packages the existing SwadConnect mobile-responsive React applications in native Capacitor 7.6.11 containers. It is intentionally a **hybrid app**, not a rewrite in React Native, Kotlin or Swift. The web applications and shared FastAPI/PostgreSQL backend remain the source of truth. No existing database migration or business workflow has been removed or replaced.

The four apps have independent native identities, launcher icons, and WebViews. The design, role navigation, shared layout and display settings are preserved. Android starts with the phone's system font scale (WebView text zoom); in-app Display size still supports Automatic, Comfortable, Large and Extra large. Capacitor's Android edge-to-edge margin handling and keyboard resize are enabled. Test on real phones to confirm notches, gesture navigation, keyboard, accessibility and very large text.

| App | Android / iOS bundle identifier |
|---|---|
| Customer | com.swadconnect.customer |
| Restaurant partner | com.swadconnect.partner |
| Rider | com.swadconnect.rider |
| Admin | com.swadconnect.admin |

## A. Review the sample-data APKs first (no PC backend needed)

Extract the Android preview ZIP. There are four separate **debug** APKs:

- SwadConnect-customer-preview-debug.apk
- SwadConnect-partner-preview-debug.apk
- SwadConnect-rider-preview-debug.apk
- SwadConnect-admin-preview-debug.apk

Transfer them to your Android test device. Open each from Files and follow Android's installation prompts. If Android asks, allow installation from that particular trusted file manager for this test; turn the permission off again after installing. Do not turn off device security protections. Open the four Swad launcher icons. A preview-mode status label tells you when you are using sample data. The customer preview includes the existing illustrative food catalogue. The bundle includes its UI and food assets; remote fonts may fall back when offline.

The preview is not a live customer account. Sample orders, restaurant updates and rider actions are local to each preview app and will not sync with your existing database or other installed apps. Connected-only Phase 3 screens may show the earlier preview controls rather than the live transaction interfaces. Do not enter real payment details or private data in this mode.

## B. Test with the existing database using Android USB debugging

The separate USB-connected APKs use the same app identities and build signing key as the preview APKs but use the real FastAPI API at **http://127.0.0.1:8000/api/v1**. On Android, the port must be forwarded over USB; simply starting a PC server is not enough. These are local debug builds, not production apps. Keep this HTTP transport on the USB connection and do not expose it publicly. Use a dedicated test DB and test accounts for destructive actions.

1. On your Windows PC, use the existing working PostgreSQL configuration and Phase 3 backend. Keep your original database and handover secret; use a test copy where possible. Do not run SQLite migration again.
2. In **backend/.env**, append the exact mobile origins to your existing allowlist. The following is a local example preserving the default Vite origins:

```dotenv
SWAD_CORS_ORIGINS=http://localhost:5181,http://localhost:5182,http://localhost:5183,http://localhost:5184,http://127.0.0.1:5181,http://127.0.0.1:5182,http://127.0.0.1:5183,http://127.0.0.1:5184,http://localhost,https://localhost,capacitor://localhost
```

Do not use a wildcard. Keep any existing approved origins. This is a backend configuration change, not a command to paste at the PowerShell prompt. Restart FastAPI because both CORS and WebSocket origin checks use this list.

3. Start the backend inside backend:

```powershell
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Start the background worker in another backend terminal for scheduled bookings:
```powershell
.\.venv\Scripts\python.exe -m app.connected.task_worker
```

Verify http://127.0.0.1:8000/health from the PC.

4. Install Android SDK Platform-Tools (included in Android Studio; standalone installation also works). On the test phone enable Developer options and USB debugging. Connect your own test phone by USB; accept the computer authorization prompt only for your own PC.

```powershell
adb devices
adb reverse tcp:8000 tcp:8000
adb reverse --list
```

If adb is not on PATH, on a default Windows Android Studio installation use:
```powershell
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" devices
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:8000 tcp:8000
```
Use the correct device path if your SDK is installed elsewhere. If more than one device is connected, run `adb -s DEVICE_SERIAL reverse tcp:8000 tcp:8000` for each intended device. Re-run the reverse command after reconnecting/restarting the phone if required.

5. Install the USB debug APKs instead of the preview APKs (same IDs; they replace one another). If Android reports a signature mismatch, uninstall the previous QA app first; uninstalling deletes its local data. If changing modes, close/reopen the app and sign in with the appropriate **existing** role account. The apps use the existing account system and orders. The PC does not need the Vite web dev server running for APKs, because the UI is packaged inside the app.

6. End a test by disconnecting/revoking the USB authorization if appropriate. Do not distribute USB builds to public users. A deployed trusted HTTPS API is required for remote testing.

### Troubleshooting

| Symptom | What to check |
|---|---|
| Connection refused / network error | PC health, USB debugging, adb reverse, exact same port (8000) |
| CORS / WebSocket disconnected | Append native origin to existing backend allowlist, restart Uvicorn |
| App sees sample data | You installed the preview APK, not the USB APK |
| App not installed | Correct Android version; debug signature conflict; uninstall previous QA variant if okay to erase local data |
| Scheduled order never releases | Background worker must be running |
| Map / OTP / payment unavailable | Configure provider test credentials and complete native integration tests |
| Missing fonts offline | Existing online font loads can fall back; still verify review against a connected device |

## C. Build the APKs yourself using source

Install Node.js 20+ (Node 22 LTS is a sensible choice for this pinned Capacitor v7 toolchain), Android Studio, a Java 21 **JDK** (not only a JRE), Android SDK Platform 35, Android SDK Build-Tools 34.0.0 and 35.0.0, and Platform-Tools. Android Studio's SDK Manager can install the SDK packages and accept licenses. Set ANDROID_HOME to your actual SDK path and JAVA_HOME to your JDK. Use the inner swadconnect project folder containing package.json.

```powershell
npm.cmd ci
npm.cmd run mobile:android -- all preview
```

For one app:
```powershell
npm.cmd run mobile:android -- customer preview
npm.cmd run mobile:android -- partner preview
npm.cmd run mobile:android -- rider preview
npm.cmd run mobile:android -- admin preview
```

The build script explicitly selects demo or connected mode, runs the app build, copies the current web bundle to the native project, syncs the native plugins, and runs Gradle assembleDebug. Result APKs are under mobile-output/preview. It uses Gradle wrapper 8.11.1 and Android Gradle Plugin 8.7.2. Compilation needs access to official dependency repositories.

USB-connected:
```powershell
npm.cmd run mobile:android -- all usb
```
This generates mobile-output/usb. It enables cleartext only in the Android debug manifest, sets the local HTTP scheme, and adds a release guard. It does not change your app server or expose a public port.

Android Studio emulator:
```powershell
npm.cmd run mobile:android -- customer emulator
```
The emulator build uses 10.0.2.2:8000, which is the standard Android Studio emulator host alias. It requires the backend running on the host and native CORS origins.

Future HTTPS test server:
```powershell
npm.cmd run mobile:android -- all https https://YOUR_TEST_HOST/api/v1
```
Replace placeholder with a real trusted HTTPS API. This mode does not enable cleartext. No production deployment is performed here.

To open a prepared project in Android Studio:
```powershell
npm.cmd run mobile:prepare -- customer android preview
npm.cmd run mobile:open -- customer android
```
You can also open apps/customer/android directly. Repeat for each role. Do not use a regular Vite app build alone to update the APK; prepare/sync native assets after UI changes.

## D. iPhone and iPad review

The iOS Xcode/Swift Package Manager projects and both native plugin package references have been generated and synced in the source package. The iOS bundle requires a Mac with compatible Xcode (Capacitor 7 supports Xcode 16+, iOS 14+ as a framework minimum; update SDKs for deployment requirements). We have not built a signed IPA or run an iOS simulator here. Use a Mac and prepare each role:

```bash
npm ci
npm run mobile:prepare -- customer ios preview
npm run mobile:open -- customer ios
```
Choose an iPhone simulator and click Run in Xcode. For a physical device choose your signing team and device, enable Developer Mode when prompted, and use Xcode's normal signing process. Distribution through TestFlight or the App Store requires the applicable Apple Developer setup and Apple review/signing requirements. Repeat with partner/rider/admin. For a connected iPhone QA build provide a trusted HTTPS backend rather than Android's USB reverse profile:
```bash
npm run mobile:prepare -- customer ios https https://YOUR_TEST_HOST/api/v1
npm run mobile:open -- customer ios
```
No IPA is included. Apple startup/insets, dynamic type, keyboard and plugin behavior require actual iOS testing.

## E. Mobile implementation changes

- Capacitor core, CLI and native projects are pinned to 7.6.11. App and Geolocation plugins are pinned to compatible v7 releases.
- Four independent application IDs, branded S launch icons, role marker, and splash assets.
- Android system back reacts to React navigation; root exits the application. Hardware back versus open web dialogs remains a device QA case.
- Android MainActivity synchronizes accessibility text zoom at creation, resume and configuration change. The existing adjustable browser/app display scale remains available.
- Native location plugin is used for requested customer GPS address lookup, partner kitchen pinning, and active rider delivery location. Web applications retain browser fallback. No native background location permission, background location service, or continuous background tracking is enabled.
- API paths and WebSocket paths use the selected absolute backend URL in connected builds. The existing shared media resolver handles backend catalogue photos. Native debug apps do not embed credentials. Existing login and authorization remain server-side; current sessionStorage is not a permanent native secure credential store.
- The app requests native foreground GPS on explicit action only. Native push notifications, background delivery tracking, secure credential persistence, payment redirects/UPI provider SDK, deep links, universal links, production app signing, crash reporting, store policies and permission/accessibility testing are follow-up work. browser push requires same-origin web and is not a native push implementation.
- Existing backend, Phase 3 migration, web app routes and business logic remain unchanged. No SQLite reimport, database replacement, CI/CD, or cloud deployment is needed for preview.

## F. QA checklist for your real phone

| Area | What to test |
|---|---|
| Customer Home | Search only in expected places, location, restaurant names below images, compact offer tiles, food suggestions/price/protein rows |
| Customer order | Dish details, add/remove, options, cart, address, cash checkout, orders and favourites |
| Restaurant | Profile, menu/CSV import, automatic or uploaded photos, stock updates, active and scheduled orders |
| Rider | Accept/manage order, delivery steps, confirm cash reconciliation status, foreground GPS only |
| Admin | Dashboard tiles, filters, lists, forms, order dispatch, delivery zones and cash review |
| Device UI | Small/large phones, landscape/tablet, normal and extra-large font, dark/light, screen reader, keyboard, scrolling and bottom navigation |
| Network | USB connect/disconnect, server loss, retry, stale views, session re-login and no duplicate order submissions |
| Cross-app | Use only the connected builds; add restaurant/dishes, approve, customer discovers orders, partner accepts and rider sees assignment |

Note the phone make/model, Android/iOS version, display/font setting, app name, screen, expected and actual behavior. Share screenshots (hide contact details/tokens) and I can update the shared source and regenerate the APKs.

## G. Verification and release status

- All four frontend TypeScript checks passed.
- All four preview web bundles compiled; all four Android projects synced.
- Headless Chromium checked the actual synced preview web assets: 64 screen/viewport/display-setting cases, all passed. Test used 4 representative pages per app and four combinations (320px auto, 390px auto, 390px large, 430px extra) with no document-level horizontal overflow or uncaught page exceptions. This is browser layout QA, not a physical Android device or native plugin test.
- iOS native scaffolds and Swift Package Manager plugin sync succeeded. No Xcode compilation or iPhone install.
- All eight Android debug APKs (four preview and four USB) successfully compiled with Gradle; signatures, package IDs, target/minimum SDK, debuggable flag, cleartext policy, bundle identity, packaged web assets and expected API base were verified. SHA-256 and signing certificate digests are recorded in the APK delivery manifest. No real device installation, native geolocation, actual third-party services or production load test was performed here. These packages are for personal QA, not public deployment.
