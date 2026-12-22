# SwadConnect API

FastAPI skeleton for the admin, partner and rider apps. Every route the frontends need is declared and returns **501 Not Implemented** until you build it, so the OpenAPI page at `/docs` doubles as the API contract.

## Structure

```
backend/
├── app/
│   ├── main.py                 # App factory, CORS, /health
│   ├── core/
│   │   ├── config.py           # Settings from environment / .env
│   │   ├── security.py         # JWT create/decode
│   │   └── deps.py             # current_user, require_role("admin" | "partner" | "rider")
│   ├── db/
│   │   ├── base.py             # Declarative Base + timestamps mixin
│   │   └── session.py          # Engine (created lazily) and get_db dependency
│   ├── models/                 # Draft tables: users, restaurants, menu, orders, riders, payouts, tickets, settings, audit
│   ├── schemas/                # Pydantic request/response models
│   ├── services/pricing.py     # Rider pay, commission + GST, daily bonus (mirrors packages/shared/src/pricing.ts)
│   └── api/v1/
│       ├── router.py           # Mounts /auth, /admin, /partner, /rider
│       └── endpoints/          # auth.py, admin.py, partner.py, rider.py
├── alembic/                    # Migrations (no revisions yet)
├── tests/                      # Health, 501 stub and pricing tests
├── requirements.txt / requirements-dev.txt
└── Dockerfile
```

## Run locally

```bash
cd backend
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt -r requirements-dev.txt
cp .env.example .env
uvicorn app.main:app --reload                           # http://localhost:8000/docs
pytest
```

The app starts without a database. When you are ready for one:

```bash
docker compose up -d db                                 # from the repo root
alembic revision --autogenerate -m "initial tables"
alembic upgrade head
```

## Building an endpoint

1. Review the draft model in `app/models/` and adjust it before the first migration.
2. Add request/response schemas in `app/schemas/<domain>.py`.
3. Replace `todo()` in the endpoint with real logic, using `db: Session = Depends(get_db)` and `user = Depends(require_role("partner"))`.
4. Switch the matching frontend store action to call its `services/*.service.ts` method.

## Things to keep server-side

- Order status rules (who can move an order to which state).
- The rider handover code: store a hash on the order and check it in `POST /rider/deliveries/{id}/deliver`.
- Commission, GST, rider pay and bonuses (`services/pricing.py`), with values from `platform_settings`.
- Role enforcement for admin sub-roles and partner staff roles (the prototype only shows labels).
- Bank details: keep them with a payments provider or encrypted, not as plain columns.
