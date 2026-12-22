# SwadConnect

Food delivery platform in one repository: a customer app, an admin console, a restaurant partner app, a rider app, and the backend they will share.

| App | Folder | Dev URL | Who uses it |
| --- | --- | --- | --- |
| Customer | `apps/customer` | http://localhost:5184 | People ordering food |
| Admin console | `apps/admin` | http://localhost:5181 | Operations, support and finance staff |
| Partner | `apps/partner` | http://localhost:5182 | Restaurant owners and their staff |
| Rider | `apps/rider` | http://localhost:5183 | Delivery partners |
| API | `backend` | http://localhost:8000/docs | All three apps |

The frontends are React 19 + Vite + TypeScript. The backend is FastAPI + SQLAlchemy + PostgreSQL. Until the API is built, every app runs on demo data saved in the browser, exactly like the original HTML prototypes.

## Project structure

```
swadconnect/
├── apps/
│   ├── admin/                 # Admin console
│   │   └── src/
│   │       ├── components/    # Layout, Table
│   │       ├── data/seed.ts   # Demo data (delete when the API is live)
│   │       ├── pages/         # One file per route: Dashboard, Orders, Restaurants, ...
│   │       ├── services/      # api.ts (HTTP client) + admin.service.ts (endpoint contract)
│   │       ├── store/         # Zustand store: state + actions, selectors
│   │       └── types.ts
│   ├── partner/               # Restaurant partner app (same layout, plus pages/menu/ for the dish form and CSV import)
│   ├── rider/                 # Rider app (same layout)
│   └── customer/              # Customer app: home, kitchen menu, cart/checkout, live tracking, orders, account
│       └── src/data/          #   catalog.ts (kitchens + menus), content.ts (cravings, coupons, fees), images.ts
├── packages/
│   ├── ui/                    # @swad/ui: theme.css (dark/light, orange accent) + shared components
│   │                          #   TopBar, Modal, Toast, Badge, Switch, StatCard, ChipTabs, Faq, Field, SignedOut
│   └── shared/                # @swad/shared: formatters (₹, time ago), pricing rules, shared types, API client
├── backend/                   # FastAPI skeleton (see backend/README.md)
├── docs/customer-feature-analysis.md   # Market comparison and customer backlog
├── docker-compose.yml         # Postgres (+ API) for local development
└── .github/workflows/ci.yml   # Typecheck + build frontends, run backend tests
```

## Getting started

Requirements: Node 20+, and Python 3.11+ for the backend.

```bash
npm install            # installs all apps and packages (npm workspaces)
npm run dev            # starts all four apps together
# or one at a time
npm run dev:customer
npm run dev:admin
npm run dev:partner
npm run dev:rider
```

Other scripts: `npm run typecheck`, `npm run build` (outputs to `apps/*/dist`).

Each app has an `.env.example`. Copy it to `.env.local` to override `VITE_API_URL`. In development, requests to `/api` are proxied to `http://localhost:8000`.

## How data flows (and where the API goes)

```
page component  →  store action (store/use*Store.ts)  →  today: updates demo state in localStorage
                                                         later: calls services/*.service.ts → backend
```

- **Pages never touch storage or fetch directly.** They call store actions such as `cancelOrder(id, reason)` or `acceptOrder(id, prepMinutes)`.
- **`services/*.service.ts` already lists every endpoint each screen needs**, with the matching routes stubbed in `backend/app/api/v1/endpoints/`. They are not called yet.
- To move a screen to the real API: implement the backend endpoint, then change the store action to `await` the service call and put the response into state. Add React Query later if you want caching and refetching.
- Prototype-only pieces are marked: demo controls on Home / Overview / Orders, `data/seed.ts`, "Demo: verify all", and the customer code shown on the rider card (the server must verify that code; the rider app should never receive it).

## Customer app notes

- Sample food photos load from Unsplash (free licence). Swap the URLs in `apps/customer/src/data/images.ts` for your own CDN; a styled placeholder shows if an image fails.
- Fonts: Oswald (hero), Fraunces (section titles), Plus Jakarta Sans (body), from Google Fonts.
- English, Hindi and Telugu are wired for the most visible strings in `src/lib/i18n.ts`.
- Order tracking runs on a 90-second demo clock. The 4-digit delivery code it shows is the same code the rider app asks for at handover.
- See `docs/customer-feature-analysis.md` for what competitors offer and the backlog.

## Shared design

All four apps import `@swad/ui/theme.css` and the shared components, so a colour or component change applies everywhere. Each app only sets its page width and base font size in `src/index.css`.

## Pushing to Git

```bash
git init
git add .
git commit -m "Initial SwadConnect monorepo: admin, partner, rider apps and backend skeleton"
git branch -M main
git remote add origin <your-repo-url>
git push -u origin main
```

`node_modules`, build output, `.env` files and Python caches are already in `.gitignore`.

## Adaptive mobile UI

See [mobile responsive QA and startup guide](docs/mobile-responsive-qa.md) for adaptive layouts, display size settings, viewport test coverage, and optional browser smoke tests.

## Customer locations and favourites

See [customer location and favourites setup](docs/customer-location-and-favourites.md) for nationwide address entry, optional Google Maps configuration, demo serviceability and storage limitations.

## Admin responsive redesign

See [Admin responsive redesign and QA guide](docs/admin-responsive-redesign.md) for screen-by-screen changes, run instructions and the optional browser regression tests.

## Rider responsive redesign

See [Rider responsive redesign and QA guide](docs/rider-responsive-redesign.md)
for all six redesigned screens, delivery workflow, startup instructions and
optional browser regression tests.
