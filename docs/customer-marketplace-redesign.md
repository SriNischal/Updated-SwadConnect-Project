# Customer marketplace redesign

This pass builds on the existing customer responsive redesign, preserving the
SwadConnect brand and existing customer state, routes and ordering logic. It is an
original design informed by common food-delivery discovery patterns rather than
a copy of another app.

## Changes
- Search-first home, prominent delivery location, saved addresses, favourites,
  notifications and cart; mobile bottom navigation remains.
- Compact, manually controlled three-offer carousel; cuisine photo buttons with
  accessible expanded state; collection shortcuts.
- Nearby restaurants sorted by estimated distance by default. Visible count,
  cuisine filters, one-tap preference filters, advanced filter dialog and
  sorting. On small screens the initial two restaurants can be expanded.
- Restaurant name, rating, delivery estimate, distance, cost, cuisine and offers
  below each image. Dish metadata, price, nutrition and favourite heart on
  location-specific discovery cards; four dishes initially per home collection
  with a See all control.
- Existing Veg mode accessible on the home screen as well as account. Search,
  restaurant menu, cart, checkout, scheduled order, tracking, favourites and
  account routes still use the existing state and business logic.
- Consistent typography, responsive grids, calm neutral surfaces, touch targets,
  dark mode and large-display behaviour. No additional runtime dependency.
- 22 locally bundled illustrative WebP food photos. These are original generated
  assets, not real merchant photos. Dishes without a matching photo use a neutral
  placeholder. Replace them with real, merchant-supplied imagery in production.

## Files modified
- apps/customer/src/pages/Home.tsx, Search.tsx
- apps/customer/src/components/Header.tsx, Icon.tsx, RestaurantCard.tsx,
  SuggestedFoodCard.tsx, Layout.tsx
- apps/customer/src/data/images.ts, catalog.ts
- apps/customer/src/index.css
- apps/customer/public/food/*.webp (new)
- scripts/customer_responsive_smoke.py
- README.md and this guide

No other applications, shared packages, backend logic or database schema
were intentionally changed. See the previous customer QA and location guides
for the existing architecture and limitations.

## Run
From the directory containing the root package.json, using Node.js 20+:
```sh
npm install
npm run dev:customer
```
Open http://localhost:5184. On Windows PowerShell, use npm.cmd if script
execution policy prevents npm.ps1 from running. The monorepo typecheck and
build are available with npm run typecheck and npm run build.

## QA
The regression suite tests eight customer routes across multiple widths,
display settings, themes and cart/order states; it also exercises the new
discovery features, saved addresses, favourites, order workflow and settings.
With the dev server running and Python Playwright installed:
```sh
python scripts/customer_responsive_smoke.py --mode all --report customer-qa.json
```

## Production limitations
The catalogue and order flow remain demonstrative and client-side, just as
before this redesign. Distance is estimated from mapped sample locality
coordinates, not real-time road traffic or delivery availability. Payments,
live delivery status and device geocoding require supported production
integrations. No real restaurant or rider has been contacted. Browser testing
does not substitute for physical Android/iOS device testing.

## Verification results for this release
- TypeScript checks and production builds passed for all four apps.
- 344 Chromium layout checks passed, eight customer routes across 320–1600px,
  light/dark themes, automatic/comfortable/large/extra-large display size,
  populated/empty state, and landscape screens; no detected viewport overflow
  or unexpected JavaScript/console errors.
- Four full discovery-to-order workflow runs passed at 390, 768, 1440 and
  320px (extra-large text), including offer navigation, cuisine filters,
  sorting, Veg mode, search, location, favourites, checkout, cancellation,
  reorder, scheduling and account actions.
- Delivered-order review and cross-kitchen cart confirmation passed.
- Physical Android/iOS devices, live payment and production service APIs were
  not used in these tests.
