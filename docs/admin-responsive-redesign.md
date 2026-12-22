# SwadConnect Admin — responsive UI/UX redesign and QA

## Source audit

This work starts from the latest complete SwadConnect archive, including the customer location and favourites enhancement. The 203-file archive was integrity-checked, extracted, and compared byte-for-byte with the working source before changes.

The project is an npm workspace monorepo: React 19, TypeScript, Vite, React Router, Zustand/Immer and shared UI/formatting packages. The four independently runnable frontends use a shared theme and reusable controls. The FastAPI, SQLAlchemy and PostgreSQL backend is an existing scaffold. Admin data currently comes from `apps/admin/src/data/seed.ts` and the persisted Zustand store (`swad_admin_v2`), not the unfinished API endpoints.

Reviewed all Admin routes and their actions, the seed and state, selectors, types, service/API contracts, shared layout, responsive table, dialog, display-size provider, control styles, and the sibling applications' route structure and backend endpoint scaffold. The original UI had basic responsive controls and phone record labels, but at larger mobile/tablet widths a desktop table could still be dense; navigation used a wrapping top bar and a small bottom navigation; dashboard cards and time-of-day chart lacked an Admin-specific visual hierarchy. Forms, tabs, support tickets and settings shared a generic page layout.

## Screen-by-screen changes

| Screen / area | Responsive and usability changes | Preserved actions and data |
| --- | --- | --- |
| Application shell | Sticky header, grouped collapsible desktop sidebar, hamburger drawer on phones/tablets, pending counts, active page, keyboard focus and skip link | All eight routes, account, sign-in/out, light/dark theme and four existing text sizes |
| Dashboard | Five adaptive metric cards, compact mobile summary, attention links with counts, horizontal 3-hour interval bars showing exact counts | All original calculations and destinations |
| Orders | Narrow-width status dropdown, search, result count, responsive table/cards, scannable order details and timeline, touch-friendly actions | All status filters, search, view, assign verified online rider, cancellation reason and simulated refund |
| Restaurants | Search by name/area, status tabs, identity cards, labeled fields and responsive commission editor | Approval/FSSAI gating, reject, suspend, reinstate, commission update |
| Riders | Search by name/vehicle, readable KYC and online status, all fields visible in cards | Verify, reject, suspend, reinstate, collect held cash |
| Customers | Name search and active/blocked filter, identity, spend and activity records | Block/unblock |
| Payouts | Summary cards, settlement records and paid/unpaid count, adaptive numeric fields | Original settlement calculations and mark paid |
| Support | Ticket cards, status & text search, requester and reply details, accessible inline empty-reply message | Reply and resolve |
| Settings | Single-column fields on phones, wider adaptive form grids, service-area toggles, responsive team records, inline empty-name validation and audit list | All pricing/rate values, zone toggles, settings save, team add/remove, audit log |

The Admin-specific styles use the existing orange brand, light and dark theme tokens, proportional rem sizing, minimum 44px touch targets, wrapping layouts and CSS container queries, with the same shared modal, badge, filter and responsive table components. Desktop records remain tables when room permits, and convert to labeled cards as the available space or display text size requires. No duplicate interactive record trees are rendered. No new runtime dependency was added.

## Modified files

- `apps/admin/src/components/Layout.tsx` — navigation shell and account controls.
- `apps/admin/src/components/Table.tsx` — isolated Admin responsive-table wrapper.
- `apps/admin/src/components/AdminIcon.tsx` — new lightweight reusable interface icons.
- `apps/admin/src/components/AdminUI.tsx` — new reusable headings, metrics, filters, search, identity and count components.
- `apps/admin/src/index.css` — Admin layout, component styles and adaptive breakpoints.
- `apps/admin/src/pages/Dashboard.tsx`, `Orders.tsx`, `Restaurants.tsx`, `Riders.tsx`, `Customers.tsx`, `Payouts.tsx`, `Support.tsx`, `Settings.tsx` — all eight pages.
- `README.md` — link to this guide.
- `docs/admin-responsive-redesign.md` — this audit and QA report.
- `scripts/admin_responsive_smoke.py` — optional reproducible Chromium layout and interaction regression checks.

The Admin route configuration, Zustand store, seed, selectors, types, API services, shared UI package, other three frontends, backend, and package manifests are untouched. Storage keys and original business calculations are preserved.

## Run on Windows

Extract the updated archive. Open the inner `swadconnect` folder (the folder with `package.json`) in PowerShell:

```powershell
npm.cmd install
npm.cmd run dev:admin
```

Open http://localhost:5181. The `npm.cmd` form also works if PowerShell's npm.ps1 script execution is restricted.

To check and build all four frontends:
```powershell
npm.cmd run typecheck
npm.cmd run build
```

To try the Admin demo on a phone connected to the same trusted local network, run `npm.cmd run dev -w @swad/admin -- --host 0.0.0.0` and open `http://<computer-local-IP>:5181` on the phone. Allow local access through the firewall only as needed; do not expose the demo to the public internet.

## Reproduce browser QA (optional)

Run the Admin dev server in one terminal, then in a second terminal from the project root:

```powershell
python -m pip install playwright
python -m playwright install chromium
python scripts/admin_responsive_smoke.py
```

The script starts isolated browser contexts, navigates the eight pages, checks document/table/control bounds, tests the demo actions and verifies persisted state. It uses only the local Admin demo on port 5181 and intentionally blocks external requests (including the optional Google font). Never use the interaction tests against a production system. For layout-only or action-only tests, pass `--mode layout` or `--mode actions`. With `--screenshots qa-screens --report qa-report.json`, it also writes local screenshots and a JSON layout-test report. Use `--browser-executable` if Chromium is already installed at a specific path.

## QA scope and existing limitations

- Widths: 320, 375, 390, 480, 481, 600, 767, 768, 900, 1024, 1025, 1088, 1280, 1440 and 1600 CSS px. These cover all requested width bands and both navigation transitions.
- Every page in light/Automatic and dark/Extra large at all 15 widths, and every page in Comfortable/light and Large/dark at 320, 768 and 1440: 288 page-layout checks.
- End-to-end local-demo workflows at 320 (dark/Extra large), 390 (light/Automatic), 768 (dark/Comfortable), and 1440 (light/Automatic). Includes navigation, modal keyboard dismissal/focus, inline validation, status and search filters, original actions, theme/display control, demo authentication and reload persistence.
- Actual native mobile Safari/Android devices, third-party production APIs, authentication enforcement, real refunds, payouts and database synchronization are not part of this browser-demo verification. The original backend contains unimplemented API endpoints, locally simulated payments and sign-in, and role labels that require server enforcement before a real deployment. No claim of live financial or authorization testing is made.
- This revision uses current-browser CSS container queries; physical device and cross-engine QA before release remains recommended.

### Verified result

- 288/288 page-layout checks passed: no horizontal document or table overflow, no out-of-viewport tested controls and no unexpected app console/JavaScript errors in Chromium.
- All four detailed interaction runs passed, including inline empty-field validation, drawer and dialog navigation, and confirmation that a lingering toast does not obscure an open modal.
- Additional short-height checks passed at 320 × 568, 667 × 375 (landscape) and 1366 × 600 with Extra large text: opening navigation, reaching Settings, filling and submitting Add admin, and no horizontal overflow.
- TypeScript checks and Vite production builds passed for Admin, Partner, Rider and Customer. The Admin check and build were repeated after the final style and validation fixes.
- Final archive comparison confirms no changes outside the Admin UI, README, new guide and test script, so the prior customer location/favourites work is retained.
