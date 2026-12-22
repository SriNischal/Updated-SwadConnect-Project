# SwadConnect — adaptive mobile UI

## Compact customer discovery cards

Restaurant cards now keep the image on top and the name, rating, cost, offer, cuisine, delivery estimate and other details beneath it at every width, including customer search. Favourite icons remain on the photo. High-protein picks and Meals under ₹199 use the same suggested-food card and image height, with nutrition labels only when applicable. Card photos use a decorative placeholder icon if a photo cannot load, avoiding duplicate dish or restaurant names. Horizontal food rails use explicit adaptive track widths rather than allowing text columns to shrink.

Offers and the ordering options (Group order, Schedule for later and Swad One) use smaller icons, padding and gaps. On phones they are horizontally swipeable rows; at wider sizes they form an adaptive grid. Text still follows the four display size options; tiles may grow vertically so text is not clipped.

Verification: all 56 combinations (320, 360, 390, 412, 768, 1024, 1440 CSS pixels × four display sizes × light/dark) passed with no page-level horizontal overflow or uncaught JavaScript errors. Verified that all restaurant ratings and captions and all suggested-food captions are below their photos, suggested-food images have equal heights, and primary feature touch controls remain at least 44 CSS pixels high. Compared with the previous dashboard at 390 px in Automatic mode, the offer row decreased from approximately 325 px to 118 px and the ordering-option row from 278 px to 111 px. Verified group-order dialog, swipeable ordering options, favourites toggle, suggested-food navigation and search restaurant cards. Customer type check and production build passed. Remote photos/fonts were blocked during browser QA; placeholders were inspected and live photo rendering and physical phones remain unverified. Other apps and backend are unchanged.

## Customer dashboard refresh (previous revision)

The customer home screen restores the earlier welcome/food banner followed by a floating search panel, round search controls, photo-led craving tiles, a colored offer strip, and wide desktop restaurant cards. The current relative font sizes, 44-pixel minimum primary touch controls, theme preferences, measured navigation/cart spacing, and all four Display size settings remain. On phones the banner uses a shorter translated description, popular-search chips can scroll horizontally, and restaurant cards stack. Restaurant Partner, Rider and Admin source code, the shared UI, backend, and dependency manifests are unchanged from the Adaptive UI revision.

Customer home verification: 320, 360, 390, 412, 768, 1024 and 1440 CSS pixels × Automatic, Comfortable, Large and Extra large × light and dark appearance (56 combinations). All passed without page-level horizontal overflow or uncaught JavaScript errors. Verified search, popular-search chips, craving filter selection/reset, group-order dialog and display preference persistence. The customer app type check and production build passed. External remote photos/fonts were blocked for deterministic browser checks, so the existing image placeholders were visually inspected; real device and live image rendering remain to be tested.

## What changed

The four React apps (customer, restaurant partner, rider and admin) share an adaptive visual system. It uses relative typography and control dimensions, flexible grids, consistent spacing and a minimum 44 CSS pixel height for primary touch controls. Dashboard tiles, forms and cards wrap and reflow as screen space changes. Radio buttons, checkboxes, switches and their labels scale with text. Dialogs and bottom navigation adapt to available space; the customer cart and page padding account for measured navigation height. A refreshed light theme is the default for phones or browsers using light appearance, with a coordinated dark theme for dark appearance. Previously saved theme preferences are retained.

### Display size

Open an app's account menu (the avatar in Customer; the signed-in name in Partner, Rider or Admin) and choose **Display size**.

| Setting | Behavior |
| --- | --- |
| Automatic (default) | Follows the browser's available default text sizing and zoom. |
| Comfortable | 15% larger text and controls |
| Large | 30% larger text and controls |
| Extra large | 50% larger text and controls |

The display preference is saved locally in the current browser for the app. Web apps cannot reliably read every Android/iOS system display-size setting; Automatic respects the sizing exposed by the browser, and the in-app settings provide an additional adjustment. Phone rotation, device widths, browser zoom and text settings may change the layout. Existing demo data and service contracts are retained. No new production dependencies, database migrations or backend changes.

### Mobile navigation

On narrower layouts the operations apps show three primary tabs and More for the other routes. To fit larger font sizes, shorter mobile labels are used: Admin Home (Dashboard), Stores (Restaurants); Partner Home (Overview); Rider Jobs (Deliveries), Pay (Earnings). Desktop navigation retains the full labels and all routes. Customer keeps Home, Search, Orders and Account. On the smallest phones, language selection is available in Account > Preferences.

## Run locally (Windows PowerShell or CMD)

Extract the ZIP into a new folder. Open a terminal in the extracted **swadconnect** directory (the one containing package.json).

```powershell
npm install
npm run dev
```

If PowerShell blocks npm.ps1, use `npm.cmd install` and `npm.cmd run dev`.

| App | URL |
| --- | --- |
| Customer | http://localhost:5184 |
| Restaurant partner | http://localhost:5182 |
| Delivery rider | http://localhost:5183 |
| Admin | http://localhost:5181 |

The project requires Node.js 20+ (as specified in package.json).

## Verification

- Type checking and production builds for all four apps.
- Chromium browser layout checks across 32 routes: 320, 390, 768 and 1440 CSS pixels in both Automatic and Extra large modes (256 route checks).
- No page-level horizontal overflow or uncaught JavaScript errors in those checks.
- Display size settings: radio selection, size change from 16 to 24 CSS pixels, persisted scale on reload, reset to Automatic and measured navigation height for all four apps.
- Browser's default 20px text preference and fresh dark appearance preference verified on each app's home/dashboard.
- Customer customization/cart placement, checkout payment radio selection and donation checkbox interaction verified with demo data. A supplemental demo checkout-to-tracking flow passed at 320, 390, 768 and 1440 pixels in Automatic and 320, 390 and 768 pixels in Extra large.
- External font and photo requests were blocked in browser QA; existing image fallback behavior was tested. Live availability and rendering with every external font were not verified.
- These tests used simulated browser viewport sizes, not physical Android/iOS devices or live backend integrations.

### Repeat the layout smoke check (optional)

With the development servers running, use another terminal with Python 3 installed:

```sh
python -m pip install playwright
python -m playwright install chromium
python scripts/mobile_smoke.py --display-sizes auto extra --widths 320 390 768 1440
```

Add `--offline-assets` to block external image/font requests. This test creates fresh browser sessions; it does not modify project demo data stored in your normal browser.

### Recommended real-device regression

Test portrait and landscape, browser zoom, system font and display sizes, keyboard, light/dark theme and long translated labels on Chrome for Android and Safari for iOS. On physical devices (or Sauce Labs), check location, notifications, menus, quantity buttons, checkout, partner menu import/edit, rider delivery controls, admin table-card actions, and the final action beneath every scrollable page. Verify bottom navigation and cart bar do not obscure content. Backend integration, payments, live location services and authentication remain separate.
