from collections.abc import Iterator
from functools import lru_cache

from sqlalchemy import Engine, create_engine
from sqlalchemy.orm import Session, sessionmaker

from app.core.config import settings


@lru_cache
def get_engine() -> Engine:
    # Created on first use so the app (and tests) can start without a database.
    return create_engine(settings.DATABASE_URL, pool_pre_ping=True)


def get_db() -> Iterator[Session]:
    session = sessionmaker(bind=get_engine(), autoflush=False, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.close()
