# Shared restaurant and menu photos

This update is based on SwadConnect-Scaling-Foundation-Project. It uses the
same connected FastAPI and PostgreSQL backend as all four apps. No new login,
separate photo database, provider account or Google Maps key is necessary.

> For the newer automatic dish photo release, see [automatic dish photos](automatic-dish-photos.md). Missing dish photos now receive a matched illustration or neutral placeholder, including after removal. The notes below document the shared-upload feature from the previous release.

## Upgrade an existing Windows installation

1. Stop the current FastAPI process, background workers and Vite development
   servers. Back up PostgreSQL and keep your working backend/.env and persistent
   handover key (if stored in backend/data) in a private place.
2. Extract the new ZIP into a **separate** directory. Open the inner
   swadconnect directory containing package.json. Securely copy the working
   backend/.env and the same handover key/configuration from the old backend
   into the new backend. Keep the same PostgreSQL database and same role.
   Do not replace the working .env with .env.example.
3. From this new swadconnect directory, in PowerShell:

   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\python.exe -m pip install -r requirements.txt
   .\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
   ```

   The start-up migration 004_catalogue_photos creates one additional table in
   the existing database. It does not drop or replace users, menus, restaurants,
   orders or existing image fields. The schema owner/migrator must have
   permission to create that table (see the PostgreSQL guide). Do not run the
   SQLite migration or the demo seed against your existing database.
4. In another PowerShell terminal at the new swadconnect root:

   ```powershell
   npm.cmd install
   npm.cmd run dev
   ```

   You can use the existing commands in docs/scaling.md to restart the optional
   worker and other configured services. Ensure VITE_USE_MOCKS is not true.
   Both apps must use the same reachable API URL. Local Vite development
   proxies /api to 127.0.0.1:8000; on other phones/devices use the proper
   reachable HTTPS deployment URL rather than the phone's own loopback.

## Upload a dish photo

1. Open http://localhost:5182 and sign in as the restaurant partner.
2. Select your restaurant, then **Menu → Add dish** or **Edit**.
3. Choose a JPEG, PNG or WebP food photo; inspect its preview.
4. Enter dish details, choose in-stock availability as required, and click
   **Save dish**. Wait for server confirmation. Replace by selecting a new
   image and saving; remove by clicking **Remove photo** and saving.
5. Open http://localhost:5184 and sign in as a customer. Select the restaurant's
   delivery location. Approved, accepting and serviceable restaurants/dishes
   are shown according to existing visibility and availability rules.
   View the menu, home food suggestions, meals under ₹199, high-protein meals,
   favourites and the cart wherever the dish is displayed. Eligible items use
   the same merchant photo; the existing filters and suggestions still apply.
6. The customer app refreshes automatically on its normal reconciliation
   interval (30 seconds with a healthy WebSocket, 5 seconds in polling mode),
   and the optional discovery cache has a 10-second TTL. Refresh the customer
   page if you want to check the new photo immediately after a save; if Redis
   has a previous catalogue response, allow its short TTL to expire.

## Restaurant photo and logo

On the partner **Restaurant profile → Basics** screen select a cover photo
and/or logo. Review the public preview and click **Save profile**. An existing
external image URL can still be entered. The customer restaurant card and
detail cover use the cover when supplied, otherwise a supplied dish photo,
then an illustrative dish photo, the logo, or a neutral placeholder.
The logo also appears beside the restaurant name on the detail screen.

Photo-only changes do not alter restaurant approval; existing checks still
apply if business identity or address details change. No preview draft is
published until Save succeeds. Photos are intentionally public catalogue
material: only upload photos you have permission to display; never use these
controls for identity documents or private attachments.

## Backend and storage

- The existing authenticated partner actions saveDish and saveProfile remain
  the write APIs. The client previews a resized image (up to 1200px on its long
  side); the server verifies the raster and dimensions, re-encodes it as JPEG
  and strips EXIF/GPS metadata. New images are stored as BYTEA in the
  catalogue_photos table with a restaurant ID and content digest.
- New catalogue responses contain compact versioned paths rather than the
  image bytes: GET /api/v1/catalogue-images/{image_id}. The GET is intentionally
  a public raster endpoint, allowing ordinary image tags to display it without
  exposing bearer tokens. The opaque ID is not a privacy/access control.
  Restaurant discovery itself still enforces existing approval, availability
  and session rules. Only a restaurant owner can associate an internal photo
  with their restaurant or dish.
- Identical processed images are reused within a restaurant. Replacing an
  image generates a different reference; images are removed from storage when
  they are no longer referenced by active dishes or the restaurant profile.
  An already cached public copy may remain for up to five minutes.
- Existing inline data URLs, sample image paths and externally hosted URLs
  continue to display. Existing inline images are converted to separate
  storage on their next successful profile/dish save, not bulk migrated;
  external image URL availability remains the host's responsibility.
- The single shared image resolver supports the Vite proxy and a configured
  VITE_API_URL on another API host. All customer image components use it.
- PostgreSQL storage is a self-contained development/pilot strategy. For
  large-scale traffic, use object storage/CDN with upload/size controls,
  malware/content review, lifecycle policies and cache invalidation. This
  update does not provision such infrastructure or prove 20-million-user
  capacity. Production ingress and upload quotas should be bounded.

## Verify through Swagger and SQL

Visit http://127.0.0.1:8000/docs for the existing partner/customer API routes
and the new public image route. The partner save response, customer state,
customer restaurant detail and paginated catalogue return the same image
reference. A removed or invalid image ID returns 404 after the database
reference has been removed; a bad raster returns 422 when saving.

Read-only SQL in pgAdmin (select the same database as the backend):

```sql
SELECT version, applied_at
FROM swad_schema_migrations
ORDER BY version;

SELECT id, restaurant_id, octet_length(content) AS bytes, created_at
FROM catalogue_photos
ORDER BY created_at DESC
LIMIT 20;

SELECT id, data::jsonb->>'n' AS dish, data::jsonb->>'img' AS photo_reference
FROM dishes
WHERE deleted = 0
ORDER BY id DESC LIMIT 20;
```

Do not paste private credentials, original image data or access tokens into
shared chat/logs. To test on an expendable PostgreSQL database, install
requirements-dev.txt and set SWAD_TEST_DATABASE_URL per docs/scaling.md:

```powershell
.\.venv\Scripts\python.exe -m pytest tests/test_catalogue_photos.py -q
```

A separate integration suite tests binary validation, actual served JPEG
bytes, PostgreSQL persistence, approval boundaries, customer state/search/
detail/paginated catalogue, fallback, replacements, removal, ownership,
duplicate reuse and existing image compatibility.

### Verification performed for this release

All four frontend TypeScript checks and production builds passed. The isolated
PostgreSQL 16 suite passed 19 tests; two optional Redis/PostGIS tests were
skipped because those optional services were not enabled. A real Chromium
390px mobile browser smoke test used the running partner/customer React apps
and FastAPI backend, and verified the same dish photo in the restaurant card,
menu, suggestions, budget and high-protein sections, plus image replacement,
cover and logo. Tested pages showed no horizontal overflow or page errors.
Your own database and production environment have not been modified or tested.
