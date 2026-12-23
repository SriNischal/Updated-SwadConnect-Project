# Customer premium UI/UX redesign

## Scope and design system

The customer app is an independent React/TypeScript/Vite workspace in the SwadConnect monorepo. All eight customer routes, the signed-out state, and customer dialogs have been revised. No new runtime dependencies were introduced. The redesign extends the existing SwadConnect palette and photo assets, rather than reproducing another delivery platform's interface.

- Warm neutral surfaces, orange brand actions, green ordering and positive status accents, and coordinated dark-mode surfaces.
- Rem-based controls, responsive heading sizes, consistent corner radii and spacing, visible focus feedback, and the existing phone/display-size scaling mechanism.
- Shared page headings, section headings, empty states and dish-order controls; customer-only styling so admin, restaurant and rider experiences remain intact.
- One marketplace search, visible location and favourites shortcuts, measured bottom bars, and a dedicated checkout confirmation area that replaces the mobile tab bar while a cart is populated.
- Existing local food photography and image fallbacks; restaurant and dish names below their images. The photos are illustrative, not verified restaurant photographs.

## Screen changes

| Screen | Redesign |
| --- | --- |
| Home | Compact photo-led offers, cuisine choices and featured collections; local restaurant cards, saved-address and heart controls, nearest-first discovery; direct add buttons on food recommendations. |
| Search | Consistent page header, dish/restaurant results and shared marketplace search; direct dish ordering and favourites. |
| Restaurant | Photo hero, service/rating/distance facts, compact offers sheet, menu search and filters, mobile section selector, diet indicators, dish photo and quantities/customisation. |
| Checkout | Items first, thumbnails and quantity controls, optional meal complements, address and delivery choices, coupon, tip and grouped payment options, transparent bill, dedicated sticky order action. |
| Orders | Restaurant images, order details/status, filter tabs, tracking, reorder and rating actions. |
| Tracking | Clear arrival/status banner, delivery code, existing simulated map and order timeline, rider details and support. |
| Account | Profile summary, shortcuts, restaurant/dish favourites tabs, addresses, preferences, membership, wallet and referrals. |
| Help | Consistent search and FAQ sections, support request validation. |
| Signed out | Responsive photo-led demo sign-in; existing demo sign-in behavior remains unchanged. |
| Dialogs | Shared scrollable sheets on mobile and centered dialogs on desktop; retained accessible modal mechanics and actions. |

## Source files

New:
- `apps/customer/src/components/CustomerUI.tsx`
- `apps/customer/src/components/DishOrderControl.tsx`
- `apps/customer/src/premium.css`
- `docs/customer-premium-redesign.md`

Updated:
- `apps/customer/src/components/Bits.tsx`
- `apps/customer/src/components/DishRow.tsx`
- `apps/customer/src/components/Layout.tsx`
- `apps/customer/src/components/SuggestedFoodCard.tsx`
- `apps/customer/src/main.tsx`
- `apps/customer/src/pages/{Home,Search,Restaurant,Checkout,Orders,Track,Account,Help}.tsx`
- `scripts/customer_responsive_smoke.py`
- `README.md`

Restaurant data, backend, operations apps, shared packages, existing storage and ordering business logic remain unchanged.

## Run and verify

Install Node.js 20 or newer. Extract the archive, open a terminal in the inner `swadconnect` directory (the directory containing the root package.json), and run:

```powershell
npm.cmd install
npm.cmd run dev:customer
```

Visit http://localhost:5184. Use `npm.cmd run dev` for all four apps. On macOS/Linux use `npm` instead of `npm.cmd`.

For builds and type checks: `npm run typecheck` and `npm run build`.

The optional automated customer QA script uses Python Playwright and Chromium:
```sh
python -m pip install playwright
python -m playwright install chromium
python scripts/customer_responsive_smoke.py --mode all --report customer-layout-report.json
```
Keep the customer development server running while executing the script. The script checks viewport and control overflow, route-specific state and navigation, and browser errors. All data is isolated demo data; external requests are blocked under the test harness.

## Production limitations

This project is still a frontend demo. No production authentication, live restaurant catalogue, payment gateway, rider GPS, real delivery estimates or support submission was added. The existing optional Google Places integration needs its own configuration, real serviceable restaurant data must be provisioned, and location/distance and nutrition values are illustrative. Existing local data persists in the browser. Physical Android and iOS device testing and Safari/Firefox testing are separate release checks.

## Verification results

- Full monorepo TypeScript and production builds: passed (admin, restaurant partner, rider and customer). Customer production build re-run after the final stylesheet correction.
- Chromium layout matrix: **344 route/viewport/theme/display-size/population combinations**, zero overflow or browser-error failures. Widths from 320 through 1600 CSS pixels include breakpoint boundaries, empty states and short/landscape viewports.
- Functional regression: four viewport/theme/font combinations passed (390px light/auto, 768px dark/comfortable, 1440px light/auto, 320px dark/extra), with separate successful quick-add, restaurant offers/menu section, order review and cross-restaurant cart-replacement checks.
- Visual inspection at 390px, 1440px and 320px extra-large dark mode: corrected the order header so a long status cannot squeeze the name. Rechecked 36 populated order layouts and four sign-in layouts successfully.
- Regression testing includes location, favourites, sorting and filters, search, variant/add-on controls, cart, coupons, scheduling, payment selection, cancellation, reorder, ratings, alerts, language, theme/display size, and support form. Real external services and physical devices were not exercised.
