"""Integration tests run against a real PostgreSQL instance in isolated random schemas."""
import os
import tempfile
import uuid
import unittest
from contextlib import contextmanager
from pathlib import Path
from unittest.mock import patch
import psycopg
from psycopg import sql
from psycopg.conninfo import make_conninfo
from app.connected import db, api

@contextmanager
def isolated_postgres(include_public=False):
    url=os.environ.get("SWAD_TEST_DATABASE_URL")
    if not url:raise unittest.SkipTest("Set SWAD_TEST_DATABASE_URL to an expendable PostgreSQL test database")
    schema="swad_test_"+uuid.uuid4().hex
    # Only the newly generated schema is created/dropped; never drop the supplied database.
    with psycopg.connect(url, autocommit=True) as conn:
        conn.execute(sql.SQL("CREATE SCHEMA {}").format(sql.Identifier(schema)))
        try:
            with tempfile.TemporaryDirectory() as tmp:
                # Separate key for every test, and isolate connection pools + rate-limit state.
                test_dsn=make_conninfo(url,options="-c search_path="+schema+(",public" if include_public else ""))
                with patch.dict(os.environ,{"SWAD_DATABASE_URL":test_dsn,"SWAD_HANDOVER_KEY_FILE":str(Path(tmp)/"handover.key"),"SWAD_HANDOVER_SECRET":""}):
                    db.shutdown();api._limit.clear()
                    try:
                        yield
                    finally:
                        db.shutdown();api._limit.clear()
        finally:
            conn.execute(sql.SQL("DROP SCHEMA {} CASCADE").format(sql.Identifier(schema)))
