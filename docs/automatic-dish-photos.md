# Automatic dish photos — Partner and Customer apps

## Behaviour

When a dish has no supplied photo, SwadConnect selects an illustrative photo
from the bundled food library using its menu name, vegetarian flag, recognised
food terms, common spellings and (for generic dish names only) its menu section.
Both apps receive the same photo from the backend. The release contains 85
food illustrations and one neutral missing-photo placeholder, including
biryani variants, South Indian breakfasts, curries, rice, noodles, snacks,
beverages, sweets, burgers and pizzas. These are representative illustrations,
not photographs of the restaurant's actual preparation.

| Dish name | Matching image |
|---|---|
| Chicken Biryani / Chicken Biriyani | Chicken biryani |
| Mutton Biryani | Mutton biryani |
| Masala Dosa | Dosa |
| Idly & Vada | Idli and vada |
| Paneer Butter Masala | Paneer butter masala |
| Egg Fried Rice | Egg fried rice |
| Prawn Biryani | Prawn biryani |
| Unrecognised dish | Neutral placeholder |

Matching is not a food recognition or generation service. It does not identify
a recipe or ingredients from the image. Unreliable matches and conflicting
dietary labels use a neutral placeholder instead of an unrelated food photo.
Partners can upload their own accurate photo at any time. Actual customer
visibility still depends on restaurant approval, availability, selected
location and the collection's existing eligibility filters.

## Upgrade without changing your data

1. Stop running frontend servers, backend and workers. Back up PostgreSQL and
   preserve your working backend/.env and persistent handover key/configuration.
2. Extract the ZIP to a new folder. Open the inner swadconnect directory
   containing the root package.json.
3. Securely copy the previous working backend/.env and handover key/config
   (often backend/data/swadconnect.handover.key) into the new backend. Keep the
   same PostgreSQL database and user. Also preserve any configured frontend
   environment files, without exposing credentials.
4. Run in PowerShell from the new root:

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```

5. Open a new PowerShell terminal at the new project's root:

   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```

   Leave both terminals running. Restart configured scaling services/worker
   using docs/scaling.md if applicable. This update adds no schema migrations
   to the Shared Catalogue Photos edition, new provider keys or new backend
   dependencies. If upgrading an older edition, its pending existing migrations
   still run. Do not reseed or re-import SQLite into the existing database.

## Manual additions

1. Partner: http://localhost:5182 → Menu → Add dish.
2. Enter the dish name, price, section and correct vegetarian flag.
3. The optional photo field previews the automatic match. Leave the upload
   blank to use it; choose a JPEG, PNG or WebP if you prefer your own image.
4. Save. The dish tile shows its public image, labelled Illustrative photo if
   matched, or Photo unavailable when no reliable match exists.
5. Customer: http://localhost:5184. Sign in, select the correct location and
   open the restaurant. The same saved photo appears wherever the dish is
   eligible to be listed: menu, suggestions, under ₹199, high protein,
   favourites and cart. Labels identify illustrative and missing photos.
6. Edit a dish to upload a real photo instead. Removing that uploaded photo
   and saving returns to the matched illustration. Renaming an image-less
   dish recalculates its match. Existing image-less dishes need no re-import.

## CSV imports

The previous five-column format still works. Optional image_url and protein
columns allow supplied image URLs and declared protein per serving:

```csv
name,price,prep,section,veg,image_url,protein
Masala Dosa,129,12,Breakfast,yes,,
Chicken Biryani,179,20,Biryani,no,,30
Paneer Butter Masala,189,15,Curry,yes,,25
```

Leave image_url blank. Use Menu → Import from file; the review displays the
first ten dishes with photos, and imports up to 500 per file. Match all rows
on the server even if the preview request fails. A provided URL is retained;
the availability and accuracy of an external URL are the partner's
responsibility. Only supply photos you are authorised to display. Save
confirmation is required. CSV import adds dishes and does not replace them.

## Technical implementation

- One backend matcher: backend/app/connected/dish_images.py. Matches produce
  deterministic small public WebP references, not new image copies per dish.
  Source field imageSource is restaurant, illustrative or placeholder.
- Partner state includes the original img (empty for automatic selection),
  displayImg and imageSource. The preview endpoint is authenticated and
  partner-only: POST /api/v1/partner/menu/photo-matches (up to 500 rows).
- Customer state, discovery, restaurant detail and favourite dish cards use
  the same projected img and imageSource. Restaurant covers prefer explicit
  cover, uploaded dish photo, illustrative dish photo, logo, then neutral
  placeholder; supplied cover/logo are not changed. Uploaded catalogue photos
  continue to use the previous validation and storage implementation.
- Bundled photos: apps/customer/public/food, served by GET
  /api/v1/food/{filename}. Public static asset responses cache for 24 hours.
  The existing connected client resolves those paths using the configured API
  host. The existing Docker Compose food mount remains compatible.
- Normal customer reconciliation and discovery-cache TTL apply. Refresh the
  customer page after a successful partner save; allow the short discovery
  cache TTL (10 seconds if enabled) to expire. Both apps need to be in
  connected mode against the same backend; independent demo stores do not
  share restaurant edits.
- For scale, the static illustrations are reusable and independent of
  restaurant count. A production CDN/object store and load testing remain
  future work; this does not establish capacity for 20 million users.

Raw dish img intentionally remains blank when the image is automatically
matched. Existing blank rows therefore require no update in PostgreSQL.
Use Swagger at http://127.0.0.1:8000/docs to inspect partner state and
customer catalogue responses and compare displayImg against img.

## Verification

All four TypeScript checks and production builds passed. The full isolated
PostgreSQL integration suite passed 68 tests (2 optional Redis/PostGIS tests
skipped). Tests included 46 name/variant cases, validation of every packaged
WebP, authenticated preview, manual/CSV/legacy rows, shared role projection,
custom image precedence, rename/removal, and catalogue filtering.
The user database was not modified.

A real Chromium 390px mobile smoke test against a running FastAPI/PostgreSQL
backend and both Vite apps verified preview and saving, three CSV rows with
matching or neutral photos, identical menu and home collection images,
restaurant upload override and removal back to the illustration. Tested views
had no horizontal page overflow or uncaught browser page errors. This was
not a full real-device or production load test. Redis and PostGIS were not
exercised in this release.
