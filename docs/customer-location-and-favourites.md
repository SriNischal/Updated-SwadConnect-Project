# Customer delivery locations and favourites

## What changed

- Customers can search cities and sample areas, choose their device’s location (permission required), enter a city/town/village, locality, state, PIN and street address manually, and save/select Home, Work or Other addresses.
- The header exposes Saved addresses and Favourites. The location button identifies the selected delivery area and, when selected, the saved address label.
- Restaurant and dish hearts are independent of the link that opens the menu. The Account page lists both kinds of favourites, indicating when a favourite is unavailable at the current location. Existing saved addresses and restaurant favourites are migrated in place from the older browser store.
- Restaurant results and search are sorted nearest-first by default. The Home page shows suggestions from nearby restaurants, high-protein items (at least 25 g per serving in the sample menu), and budget items priced from ₹99 through ₹199 using the starting menu price. Customers may choose a different sort.
- Changing the delivery location refreshes local results, not the cart. To prevent accidentally using a previous delivery address, browsing a new area deselects the old address. Checkout is blocked until a mapped saved address is selected within the sample restaurant's delivery radius.

## Enable live India-wide autocomplete

An offline directory of major cities and sample mapped neighbourhoods is included. A customer can manually enter any Indian address, including a locality not in the directory. For actual nationwide street/landmark/locality autocomplete and GPS address lookup, configure Google Maps Platform:

1. Create or select a Google Cloud project and enable billing.
2. Enable Maps JavaScript API, Places API (New), and Geocoding API.
3. Create a browser API key. Restrict it to the app's website referrers (and local testing origin if needed), and to the required APIs. A Vite browser key is visible in the browser, so restrictions are important.
4. In the project root, copy the example file to `apps/customer/.env.local` (PowerShell: `Copy-Item apps/customer/.env.example apps/customer/.env.local`). Set `VITE_GOOGLE_MAPS_API_KEY` to your restricted key. Do not commit the key.
5. Restart `npm run dev:customer` (or rebuild and redeploy). Open the delivery-location picker and try the Google address search. Select a result, verify details and save the complete address.

The app requests GPS only after the customer chooses "Use current location". This requires permission and a secure browser context (HTTPS or localhost). When the optional Maps integration is not configured or fails, the app falls back to GPS coordinates, sample area search and manual entry. The Google integration has not been tested with a real billed key.

Official documentation:
- https://developers.google.com/maps/documentation/javascript/place-autocomplete-new
- https://developers.google.com/maps/documentation/javascript/load-maps-js-api
- https://developers.google.com/maps/documentation/javascript/geocoding
- https://developers.google.com/maps/api-security-best-practices

## Demo data versus production

This source project still contains only 12 sample restaurants in Delhi NCR, Hyderabad and Vijayawada. Addresses across India can be accepted, but other locations will not invent restaurant results. The app shows an empty state if no restaurant is available.

The demo uses approximate locality coordinates for restaurants and a 25 km **straight-line** distance threshold, not a road-route distance, promised coverage or live delivery ETA. If the customer's coordinates are unknown, the demo can show approximate city-centre results for browsing; checkout requires a mapped area or coordinates. The starting price and protein information are sample menu data, not independently verified nutrition values.

Saved addresses, favourites and orders are stored in the current browser's local storage. Account sync, verified restaurant coordinates and nutrition data, live menu/inventory, real service zones, delivery fees, server-side address validation and road-route ETA/distance must be implemented in the backend before production. The customer integration does not modify the admin, partner, rider or backend apps.

## Validation

Run `npm run typecheck -w @swad/customer` and `npm run build -w @swad/customer` from the project root. Optional browser checks are described in the responsive QA guide.

This revision passed the customer TypeScript check and production build. Automated Chromium checks covered nearest-first ordering, switching between named localities and cities, location-filtered suggestions, unavailable locations, saved address persistence, restaurant and dish favourite persistence, GPS with a simulated location, permission denial, old storage migration, checkout address restrictions, and normal and extra-large layouts at 320, 390, 768 and 1440 px. The Google Places selection handler was exercised with a simulated provider result, not the live Google service. Physical-device testing remains recommended.
