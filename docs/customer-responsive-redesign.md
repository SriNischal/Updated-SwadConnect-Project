# Customer mobile-first redesign

This update builds on the restaurant-partner responsive release. It changes the existing React/Vite/TypeScript customer application, not the backend or the other three applications. The existing orange, warm-neutral and green brand palette, photo-first discovery hero, typography, dark mode and shared design controls are retained.

## Screen inventory and changes

| Route | Screen | Changes |
| --- | --- | --- |
| `/` | Home/discovery | Compact offers and ordering options, nearby-restaurant jump link, responsive craving and food grids, four initial suggestions per collection with View all/Show less, image captions beneath photos, restaurant/dish favourites and nearest-first browsing. Existing location, dietary filters, nutrition, offers, and schedule/group-order entry points are retained. |
| `/r/:id` | Restaurant | Responsive cover/info section, visible save/share actions, wrap-friendly offers and section navigation, searchable/filterable menu with count and reset, accessible dish add/quantity controls, existing customisation and restaurant-switch confirmation dialogs. |
| `/search` | Search | Explicit page title, location context, clearing and URL-synchronised search, recent/popular searches, responsive dish/kitchen results and empty states. |
| `/checkout` | Cart/checkout | Full-width touch-friendly delivery options, responsive quantity/price rows, labelled cooking notes, delivery-time controls, tip/payment selections, coupon validation shown in the dialog, mobile total and place/schedule action with bill shortcut, full fee breakdown. |
| `/orders` | Order history | Responsive order cards and status filters for all, active, scheduled, delivered and cancelled orders; tracking, rating and reorder actions; confirmation before replacing a nonempty cart. |
| `/orders/:id` | Tracking | Delivery handover code presented prominently, uncropped illustrative route, status and timeline, rider contact controls, rating, order details and cancellation confirmation. |
| `/account` | Account | Profile layout and quick navigation, responsive favourites, selected saved-address cards, membership and wallet, a display-size shortcut, theme, language and vegetarian preferences, referral. |
| `/help` | Help | Searchable FAQ and accessible support-request form with inline validation. The demo honestly indicates it has not sent a message. |

## Adaptive layout and accessibility

- Responsive shared CSS, flexible columns, wrapping text, and tap targets of at least 44px for major controls. No application-wide overflow hiding.
- Header adapts from desktop navigation to compact mobile actions and a bottom navigation bar. At large text sizes on small phones, the destination occupies a full row.
- Measured floating cart and checkout bars reserve room above navigation; short viewports and virtual keyboard conditions reduce fixed UI obstruction.
- Shared display settings retain the browser's font preference in Automatic, with Comfortable (+15%), Large (+30%) and Extra large (+50%) modes. These apply to font sizes, spacing and controls using rem values.
- Existing light and dark themes, keyboard focus rings, skip link, native radio inputs, accessible modal focus trapping, rating keyboard navigation and reduced-motion support.
- External photo failures have a styled placeholder, and a new image URL can recover after an earlier image failure.
- Small-screen sections use grids or wrapping cards rather than requiring a page-width horizontal scroll.

## Preserved

The Zustand store, persisted state schema, catalogue, location/distance calculations, service APIs, backend, routes, cart pricing, order state machine, checkout serviceability, and other three apps' code are unchanged. The customer app continues to use the same existing local demo data and actions. No new npm packages.

Existing customer location support accepts manual city/locality/address entry anywhere in India, and optionally Google Maps Places with a configured key. Restaurant availability is still based on the sample data for selected areas of Delhi NCR, Hyderabad and Vijayawada; distances are estimates, not delivery route measurements.

For setup, see [customer locations and favourites](customer-location-and-favourites.md).

## Run

Use Node.js 20+ (Windows PowerShell may use `npm.cmd` instead of `npm`).

```powershell
cd C:\swadconnect\swadconnect
npm.cmd install
npm.cmd run dev:customer
```

Open <http://localhost:5184>. To run all four apps, use `npm.cmd run dev`. To expose to devices on the same trusted network, use `npm.cmd run dev -w @swad/customer -- --host 0.0.0.0`, then use the computer's LAN IP address and port 5184. Your firewall may require an inbound rule on private networks.

## Verification

Run `npm run typecheck` and `npm run build` at the repository root.

The included `scripts/customer_responsive_smoke.py` exercises the eight routes with empty and populated demo data, using 320–1600px viewport widths, all four display scales, light/dark themes, and short/landscape viewports. It checks document width, visible controls, dialog overflow and JavaScript errors. Workflows cover location selection, address saving, favourites, search, menu customisation, cart updates, coupon validation, ordering, scheduling, cancelling, rating, preferences and sign-out/sign-in.

Recorded results: all four workspace typechecks and production builds passed. Chromium completed 344 route/viewport checks with zero overflow or JavaScript-error failures and four end-to-end customer workflows plus delivered-rating and cross-kitchen replacement checks.

To run browser tests, start the customer dev server in one terminal and run the following in a second:

```bash
pip install playwright
python -m playwright install chromium
python scripts/customer_responsive_smoke.py --mode all
```

Optional flags: `--chromium /path/to/chromium`, `--screenshots /path/to/screenshots` and `--report /path/to/layout-report.json`. The tests block external requests and use isolated demo localStorage values, so they do not place real orders or charge money.

## Limitations

- This is a responsive web app, not a native Android/iOS app. Browser/system text preferences vary by platform; physical devices and Safari still require real-device QA.
- The existing backend is a skeleton: order tracking, payments, wallet, group links, membership, chat, invoices and support submissions remain demonstrations; no live transaction or communication is performed.
- Google Maps Places autocomplete, GPS permission, real network image loading, actual serviceability and cross-app backend synchronisation were not tested. External media is intentionally blocked in automated browser checks.
- Existing partial English/Hindi/Telugu translation is retained; newly introduced helper text is in English.
- Organisation-specific policies (payments, cancellation, support, membership, donation and refund terms) are demo copy, not production policy.

## Changed files

- `apps/customer/src/index.css`
- `apps/customer/src/components/{Bits,CartBar,DishRow,Header,Layout,LocationModal}.tsx`
- `apps/customer/src/pages/{Home,Restaurant,Search,Checkout,Orders,Track,Account,Help}.tsx`
- `scripts/customer_responsive_smoke.py` (new)
- `docs/customer-responsive-redesign.md` (new)
- `README.md`
