# Customer discovery refinement

## Review
Reviewed publicly available Swiggy and Zomato listings, published UX screenshots
and product walkthroughs. Market patterns include a prominent catalogue search,
location-first header, photo-led quick categories, compact offer presentation,
ratings and delivery information alongside restaurant discovery.
The review did not involve signing in to either service or operating their live
native apps. SwadConnect uses an original visual design, its own catalogue and
illustrative photos, not competitor artwork or UI assets.

## One food search
- Home and results use a single DiscoverySearch component in their shared app
  header. The old independently rendered search forms and Search navigation
  links have been removed. No repeated global search in the home body, desktop
  navigation or mobile bottom bar.
- The input searches restaurants, cuisines or dishes in the active location.
  Enter or the search button submits; clearing returns to the location-aware
  recent and popular search screen. An exact restaurant-name search defaults
  to the Restaurants tab; other queries retain dish/restaurant result options.
- Use Home to access catalogue search from non-discovery screens. Menu search
  filters only the open restaurant, address search finds a delivery location,
  and help search filters FAQs. These intentionally distinct, contextual
  controls are not duplicates of global search.
- Mobile navigation: Home, Orders, Cart (with quantity badge), Account.
  Saved addresses, favourite heart and account menu remain immediately
  accessible in the location header. Notifications are in the mobile quick
  account menu, including unread indicator; desktop keeps its header bell.
- On wide displays, search sits inline with delivery information. On phones
  and accessibility layouts, the input gets its own full-width row.

## Discovery
A lighter location-first mobile header gives priority to looking for food.
The offer banner is shorter and its arrows are integrated into the image,
retaining three offers and the restaurant link. First-order coupon terms
identify the existing discount cap and minimum order. Cuisine circles still
have labels beneath. Three compact collection shortcuts link to suggested
dishes, meals under ₹199 and high-protein options. The restaurant list follows
with nearest-first sorting, filters and more compact photo-led cards. On
suitable mobile widths two restaurants fit side by side; four initial cards
are displayed with an expand action when more exist. Larger text and narrow
phones can fall back to one column. All existing catalogue details and
favourite actions remain accessible.

## Source files
- apps/customer/src/components/DiscoverySearch.tsx (new)
- apps/customer/src/components/Header.tsx, MobileNav.tsx, Layout.tsx,
  RestaurantCard.tsx
- apps/customer/src/pages/Home.tsx, Search.tsx
- apps/customer/src/data/content.ts, src/lib/i18n.ts, src/index.css
- scripts/customer_responsive_smoke.py
- README.md and this document.

The admin, partner, rider, shared packages and backend remain unchanged.
No additional dependencies were added. The preceding customer guide documents
the local sample catalogue, generated food images and prototype integrations.

## Run
From the root of the extracted project (Node.js 20+):
    npm install
    npm run dev:customer

Open http://localhost:5184. PowerShell can use npm.cmd if npm.ps1 is blocked.

## Verification
Customer typecheck and production build passed. The updated browser test
suite includes checks that only one global catalogue search exists on Home
and search results and zero on other screens, and that navigation does not
contain a second Search entry. Functional runs passed on 390, 768, 1440 and
320px (extra-large text) with dish and exact restaurant-name searches,
clearing, recents, offer browsing, filtering, visual expansion, sorting,
location changes, favourites, ordering and account actions. A delivered
review and cross-restaurant cart confirmation also passed.

Full release verification:
- 344 layout checks passed (all eight customer routes, 320–1600px,
  light/dark mode, four display-size settings, empty/populated cart and
  order states, landscape and short viewports). No tested horizontal overflow
  or unexpected JS/console errors.
- 4 complete functional workflow passes and review/cross-restaurant
  confirmation passed.
- TypeScript checks and production builds passed for all four apps.
- No physical iOS/Android device test or production backend/payment test was
  performed. The unchanged customer catalogue remains a local demonstration,
  with generated illustrative photos and estimated location-based distances.
