# Rider responsive redesign

## Scope and architecture

The input was the complete SwadConnect Admin Responsive Redesign archive (207
files). Its React 19 / TypeScript / Vite npm-workspace architecture, React Router
routes, shared UI library, shared pay calculations, and FastAPI scaffold remain
the same. All six Rider routes, shared components, settings, demo data, store
actions and API-service contracts were reviewed before changes.

The old Rider shell was replaced with a rider-specific responsive navigation
system. The original delivery workflow had several actions, statuses and
payment details sharing generic cards; on narrow screens these could be hard
to scan. The profile and earnings layouts also needed more deliberate reflow.

## Screen-by-screen changes

| Route | Responsive improvements |
| --- | --- |
| Home (`/`) | Availability panel, full-/part-time toggles, online/offline action, current delivery prioritized when active, request cards, adaptive overview tiles, illustrative area demand. |
| Deliveries (`/deliveries`) | Active delivery lifecycle with step progress and clearly separated pickup/drop, distance, pay, cash collection and next action. Searchable, filterable history. |
| Earnings (`/earnings`) | Adaptive earnings and cash tiles, payout date, deposit button, per-delivery pay breakdown and rate card; rows turn into labelled cards when the available content width is too narrow. |
| Incentives (`/incentives`) | Accessible bonus progress, milestones, next target, rejection eligibility and peak-hour information. A reached milestone is labelled at risk if the existing rejection rule is exceeded; no pay or bonus calculations changed. |
| Profile (`/profile`) | Document status and verification progress, labelled input fields, responsive personal/vehicle/bank/emergency sections, inline name validation and save action. |
| Help (`/help`) | Searchable FAQ, emergency phone link, tickets and responsive support dialog with inline validation. |

Navigation: fixed Home / Jobs / Pay / More shortcuts on narrow screens (all
six routes remain accessible); collapsible sidebar at wider desktop widths.
The account menu retains profile, theme, display size and demo sign-out.
The existing Automatic, Comfortable (+15%), Large (+30%) and Extra large
(+50%) display preferences use relative font/control sizes. The Rider uses
responsive grids, content-based table/card reflow, safe-area padding, measured
navigation space, touch-sized controls, keyboard focus and reduced-motion
preferences. Mobile keyboard accommodation uses the shared visual-viewport
detection. The existing SwadConnect orange accent and light/dark theme remain.

## Preserved functionality and data

The Zustand Rider store, state shape, storage key (`swad_rider_v2`, version 1),
shared pricing logic, routes, business rules, API service contracts and backend
have not been changed. The existing verification-before-online rule, one active
delivery limit, request generation/acceptance/rejection, pickup/drop transitions,
handover code verification, COD cash totals, deposit, profile, tickets and
sign-in/out remain. New history and FAQ filters are UI-only. The displayed code
is explicitly marked as demo-only, and the original demo code validation is
retained. No dependencies were added.

The Customer, Admin and Restaurant Partner source files and shared packages
are unchanged from the input archive. Existing browser data is retained when
the app is opened on the same origin.

## Validation completed

- All four applications passed `npm run typecheck` and `npm run build`.
- Chromium: 258 route/viewport/theme/display-size checks (6 screens, 43
  combinations), zero page-width/control/table overflow failures and no
  unexpected JavaScript/console errors.
- Populated states checked at 320, 375, 390, 480, 481, 600, 767, 768, 900, 1024,
  1025, 1088, 1280, 1440 and 1600 px in light/Automatic and dark/Extra large;
  Comfortable and Large at 320/768/1440; four empty-state widths and three
  compact/landscape viewport cases.
- Four complete functional runs at 390/768/1440/320 px in different
  theme/display settings: verification gating, document upload simulation,
  profile validation and persistence, availability/shift, 3-request cap,
  one-active-job gating, accept/reject, navigation links, status transitions,
  missing/incorrect/correct code, delivery history and filters, cash deposit,
  incentive risk, FAQ, support message validation and ticket persistence,
  navigation and modal keyboard/focus behavior, display size/theme and
  demo sign-in/out. All passed.
- Visually reviewed all six routes at 390 and 1440 px and 320 px with Extra
  large text in dark mode; inspected mobile support and handover views.
- Automated tests run in a new isolated browser context and use demo state
  only. The map and emergency phone link destinations are checked without
  invoking external maps or calls; external font/network requests are blocked
  in these tests.

## Limitations

This is the existing locally persisted prototype, not a production dispatch
system. No actual documents are uploaded, login is not server-authenticated,
incentive/pay/cash figures are demo calculations, support tickets are saved
locally, and live dispatch, GPS/demand, payment settlement, server OTP and APIs
are not wired. Do not enter real personal or bank details into the demo.
None of these backend functions were introduced by this UI-only update.
The tests emulate screen sizes in Chromium, not real phones or iOS Safari.
Physical-device testing, actual map navigation, native keyboard behavior and a
full screen-reader/accessibility audit remain recommended.

## Run locally

Extract the ZIP and open the inner `swadconnect` folder containing the root
`package.json`. Requires Node.js 20 or newer. Windows PowerShell:

```powershell
npm.cmd install
npm.cmd run dev:rider
```

Open http://localhost:5183. To start all four apps, run
`npm.cmd run dev` instead. To test on a phone on the same trusted Wi-Fi,
use `npm.cmd run dev -w @swad/rider -- --host 0.0.0.0` and open
`http://<computer-LAN-IP>:5183` on the phone. Allow access in your local
firewall only if necessary; don't expose the unauthenticated demo publicly.

To reproduce the automated checks (optional; Python and Playwright required):

```bash
python -m pip install playwright
python -m playwright install chromium
python scripts/rider_responsive_smoke.py --screenshots rider-qa --report rider-qa/layout.json
```

Keep the Rider dev server running in a separate terminal. Use `--mode actions`
or `--mode layout` for a subset. Use `--browser-executable` to specify your
installed Chromium if needed.

## Changed files

Existing files modified:
- `apps/rider/src/components/Layout.tsx`
- `apps/rider/src/components/DeliveryCard.tsx`
- `apps/rider/src/index.css`
- `apps/rider/src/pages/Home.tsx`
- `apps/rider/src/pages/Deliveries.tsx`
- `apps/rider/src/pages/Earnings.tsx`
- `apps/rider/src/pages/Incentives.tsx`
- `apps/rider/src/pages/Profile.tsx`
- `apps/rider/src/pages/Help.tsx`
- `README.md`

New files:
- `apps/rider/src/components/RiderIcon.tsx`
- `apps/rider/src/components/RiderUI.tsx`
- `scripts/rider_responsive_smoke.py`
- `docs/rider-responsive-redesign.md`
