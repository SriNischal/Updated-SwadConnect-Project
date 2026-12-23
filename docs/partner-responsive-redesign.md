# Restaurant Partner responsive redesign

## Project review and scope

The input is the complete SwadConnect Rider Responsive Redesign archive (211
files), containing the previous customer, admin and rider enhancements.
The project uses React 19, TypeScript, Vite, React Router, Zustand, the
`@swad/ui` and `@swad/shared` workspace packages, and a FastAPI scaffold.

All 11 Partner routes, shared components, the Partner store, demo data,
order workflow, menu CSV parser, dish editor and service contracts were
reviewed. The previous generic header and wrapping navigation, generic
order and dish rows, settlement table and dense forms were replaced with
restaurant-specific responsive layouts. The existing typography, colour
tokens, shared display preferences and light/dark themes remain.

## Screen changes

| Screen | Improvements |
| --- | --- |
| Overview | Restaurant availability and approval panel, accepting/closed controls, reopen selector, auto-accept, prominent new/live orders, responsive metrics and performance cards. |
| Orders | New order badges, customer notes, order value, prep time, stage progress, large actions, prep/rejection dialogs, responsive status filter and search, customer and date filters. |
| Menu | Responsive section and dish cards, vegetarian/bestseller badges, price, stock and snooze status, dish search, section and availability filters, template download, CSV preview and confirmation, better dish creation/editing forms, photo preview and errors. |
| Reviews | Rating summary, responsive distribution bars, feedback cards, reply dialog, rating/unreplied filters. |
| Insights | Responsive metrics, sales-by-day chart that switches orientation with available space, order funnel, top dishes. |
| Payouts | Expected payout, sales and deduction tiles, mobile labelled settlement cards and desktop table. |
| Offers | Responsive discount cards, creation form, live/paused switch and removal confirmation. |
| Ads | Campaign cards, budget preview, running/paused switch, creation and removal dialogs. |
| Staff | Team cards, manager/kitchen/cashier role form, removal confirmation. |
| Help | Searchable questions and expandable answers, support-ticket cards and message validation. |
| Restaurant profile | Sectioned adaptive forms for restaurant details, contact, address, pricing, serving hours and days off. |

The phone/tablet layout has persistent Home / Orders / Menu / More
navigation, a new-order count and all additional pages in a scrollable menu.
At wider laptop/desktop widths, a collapsible scrollable sidebar replaces
the bottom bar. The account menu retains restaurant profile, display size,
theme and sign-out. Existing Automatic, Comfortable (+15%), Large (+30%)
and Extra large (+50%) size settings affect relative text and controls.
Layouts use flexible grids, content-width-aware changes, wrapping controls,
safe-area spacing and measured header/navigation sizes. The existing shared
modal supplies keyboard trapping and Escape behavior. No dependencies
were added.

## Functional preservation and intentional UI decisions

The Partner Zustand store, storage key (`swad_partner_v2`, version 1),
data fields, shared pricing and settlement functions, API contracts, and
backend remain unchanged. New ordering of live cards prioritizes new orders.
Existing order stages and demo actions, store approval, auto-accept,
restaurant settings, availability, photo resizing, stock transitions,
menu sections, offers, ads, staff and reviews all retain their store actions.

Search/filter controls are UI-only. CSV import now shows a preview and asks
for confirmation before appending the rows; the original five-column parser
and append behavior are retained. Dish/section/promotion/staff deletions
now ask for confirmation before invoking the existing action. Removing a
section still moves its dishes to Not in a section. Name/message validation
is shown inline instead of only in a toast; existing numeric validation and
business calculations were not changed. Insights' top-dish caption says
quantity ordered because the original calculation includes all non-rejected,
non-cancelled orders, not just delivered orders.

The existing Customer, Admin and Rider app source, shared packages and
backend files are byte-identical to the input archive. Existing browser
data is retained when the application is run on the same origin.

## Tests and verification

- All four application typechecks and production builds passed.
- Chromium layout matrix: 11 routes, 43 viewport/theme/display-size/state
  combinations (473 checks), including 15 populated viewport widths from
  320 to 1600 px in Automatic/light and Extra large/dark, three widths each
  in Comfortable and Large, four initial-state widths, and three short-height
  or landscape cases. No document width, control or settlement table overflow
  failures or unexpected JavaScript/console errors.
- Four complete browser workflow runs in isolated storage at 390, 768, 1440
  and 320 px, including menu CSV template download, empty CSV rejection,
  import preview and save, section create/remove, dish create/edit/delete,
  uploaded photo preview, sold-out/reactivation, name validation, approval
  gating, opening and closing, auto accept, manual order acceptance/prep/
  ready/picked/delivered, rejection, search and date/customer/status filters,
  reviews and reply, insights, settlement rows, offers and ads creation/
  pause/delete, staff creation/removal, FAQs/support tickets, editable
  profile/day off, account/theme/display and sign-in/out/persistence.
- Visual review of all 11 screens at 390 and 1440 px, and at 320 px in
  Extra large dark mode. Browser screenshots are local QA artifacts, not
  part of the source archive.

The optional automated regression script is included.

## Known limitations

This UI redesign does not convert the existing demo platform into a live
restaurant service. Orders, approval, authentication, staff roles,
payouts, refunds, advertising and support tickets remain local mock
workflows; they are not connected to a production server. Dish photos are
stored locally as resized data URLs. CSV import still supports the
original basic comma-separated format with a header and five columns
`name,price,prep,section,veg`; advanced quoted fields containing commas,
Excel files and backend uploads are not implemented. Use the template
for reliable import. Do not enter actual private restaurant/staff or
banking details in the demo.

Tests use emulated viewport sizes in Chromium, not physical Android/iOS
devices, native mobile keyboards, screen readers or Safari. External
requests are blocked by the smoke test. Actual device and accessibility
verification remain recommended.

## Startup

Extract the archive and open the inner `swadconnect` directory containing
the root `package.json`. Node.js 20+ is required.

Windows PowerShell:

```powershell
npm.cmd install
npm.cmd run dev:partner
```

Open http://localhost:5182. Run `npm.cmd run dev` to start all four apps.
For same-LAN phone testing, use:

```powershell
npm.cmd run dev -w @swad/partner -- --host 0.0.0.0
```

Open `http://<computer-LAN-IP>:5182` on a phone using the same trusted
network. This is an unauthenticated demo; do not expose it publicly.

Optional QA (keep the dev server running in another terminal):

```bash
python -m pip install playwright
python -m playwright install chromium
python scripts/partner_responsive_smoke.py --report partner-qa/layout.json --screenshots partner-qa
```

Use `--mode actions` or `--mode layout` for a subset. Use
`--browser-executable` for a custom Chromium installation.

## Changed files

Existing files modified:

- `apps/partner/src/components/Layout.tsx`
- `apps/partner/src/components/OrderRow.tsx`
- `apps/partner/src/components/SimpleList.tsx`
- `apps/partner/src/components/DemoControls.tsx`
- `apps/partner/src/index.css`
- `apps/partner/src/pages/Overview.tsx`
- `apps/partner/src/pages/Orders.tsx`
- `apps/partner/src/pages/Menu.tsx`
- `apps/partner/src/pages/menu/DishModal.tsx`
- `apps/partner/src/pages/Reviews.tsx`
- `apps/partner/src/pages/Insights.tsx`
- `apps/partner/src/pages/Payouts.tsx`
- `apps/partner/src/pages/Offers.tsx`
- `apps/partner/src/pages/Ads.tsx`
- `apps/partner/src/pages/Staff.tsx`
- `apps/partner/src/pages/Help.tsx`
- `apps/partner/src/pages/Profile.tsx`
- `README.md`

New files:

- `apps/partner/src/components/PartnerIcon.tsx`
- `apps/partner/src/components/PartnerUI.tsx`
- `scripts/partner_responsive_smoke.py`
- `docs/partner-responsive-redesign.md`
