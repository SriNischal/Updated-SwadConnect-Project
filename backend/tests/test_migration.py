"""Migration tests against a real PostgreSQL database and an offline SQLite fixture."""
import hashlib
import hmac
import sqlite3
import tempfile
import unittest
from pathlib import Path
from fastapi.testclient import TestClient
from app.main import create_app
from app.connected import db
from app.connected.migrate_sqlite import TABLES,copy_data
from app.connected.security import password_hash
from app.connected.domain import DEFAULT_PROFILE,code_for
from tests.postgres_fixture import isolated_postgres

def make_legacy(path, key):
    conn=sqlite3.connect(path)
    conn.executescript((Path(__file__).parent/"fixtures"/"sqlite_v4.sql").read_text())
    conn.execute("PRAGMA foreign_keys=ON")
    password=password_hash("test-password123")
    t=1766500000123 # 13-digit epoch: proves BIGINT timestamps survive.
    conn.execute("INSERT INTO users(id,email,name,password,role,created_at) VALUES(42,'admin@legacy.local','Legacy Admin',?,'admin',?)",(password,t))
    conn.execute("INSERT INTO users(id,email,name,password,role,created_at) VALUES(43,'customer@legacy.local','Legacy Customer',?,'customer',?)",(password,t))
    conn.execute("INSERT INTO users(id,email,name,password,role,created_at) VALUES(44,'partner@legacy.local','Legacy Partner',?,'partner',?)",(password,t))
    conn.execute("INSERT INTO customer_profiles VALUES(43,'{}')")
    conn.execute("INSERT INTO restaurants(id,public_id,owner_id,profile,status,accepting,docs_checked) VALUES(99,'old-kitchen',44,?,'approved',1,1)",(db.dump({**DEFAULT_PROFILE,"name":"Legacy kitchen"}),))
    conn.execute("INSERT INTO dishes(id,public_id,restaurant_id,data) VALUES(102,'old-dish',99,?)",(db.dump({"n":"Sample legacy dish"}),))
    # Insertion order differs from lexical order; preserve original rowid sequence.
    conn.execute("INSERT INTO addresses VALUES('z-address',43,?)",(db.dump({"id":"z-address","label":"Home"}),))
    conn.execute("INSERT INTO addresses VALUES('a-address',43,?)",(db.dump({"id":"a-address","label":"Work"}),))
    nonce="legacy-nonce-fixture"
    code=f'{int.from_bytes(hmac.new(key,nonce.encode(),hashlib.sha256).digest()[:4],"big")%10000:04d}'
    digest=hashlib.sha256((nonce+code).encode()).hexdigest()
    conn.execute("INSERT INTO orders(id,customer_id,restaurant_id,status,created_at,payload,code_digest,code_secret,idempotency) VALUES(7777,43,99,'placed',?,'{}',?,?,'legacy-order')",(t,digest,nonce))
    conn.execute("INSERT INTO platform_settings VALUES(1,?)",(db.dump(db.DEFAULT_SETTINGS),))
    conn.execute("INSERT INTO notifications(id,user_id,title,body,at) VALUES(501,43,'Migrated','Legacy alert',?)",(t,))
    conn.execute("INSERT INTO dish_inventory VALUES(102,3,1,?)",(t,))
    conn.execute("INSERT INTO stock_reservations VALUES(7777,102,1,0)")
    conn.execute("INSERT INTO payment_intents(id,customer_id,idempotency,amount,checkout_data,status,created_at,updated_at) VALUES('test-intent',43,'legacy-payment',12300,'{}','pending',?,?)",(t,t))
    conn.commit();conn.close()
    path.with_suffix(".handover.key").write_bytes(key)
    return code

class ImportTest(unittest.TestCase):
    def test_migration_preserves_data_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as folder, isolated_postgres():
            path=Path(folder)/"legacy.sqlite3"
            key=b"k"*32
            expected_code=make_legacy(path,key)
            before=hashlib.sha256(path.read_bytes()).hexdigest()
            counts=copy_data(path)
            self.assertEqual(set(counts),set(TABLES))
            self.assertEqual(counts["users"],3);self.assertEqual(counts["orders"],1)
            self.assertEqual(counts["addresses"],2);self.assertEqual(counts["payment_intents"],1)
            self.assertEqual(before,hashlib.sha256(path.read_bytes()).hexdigest())
            self.assertEqual(code_for("legacy-nonce-fixture"),expected_code)
            with db.transaction() as conn:
                self.assertEqual(db.one(conn,"SELECT created_at FROM orders WHERE id=7777")["created_at"],1766500000123)
                self.assertEqual([x["id"] for x in db.rows(conn,"SELECT id FROM addresses ORDER BY added_seq")],["z-address","a-address"])
                self.assertEqual(db.one(conn,"SELECT quantity FROM dish_inventory WHERE dish_id=102")["quantity"],3)
            # Imported admin password remains valid, via the unmodified API.
            with TestClient(create_app()) as client:
                r=client.post("/api/v1/auth/login",json={"email":"ADMIN@legacy.local","password":"test-password123","role":"admin"})
                self.assertEqual(r.status_code,200,r.text)
                self.assertEqual(r.json()["user"]["id"],42)
                r=client.post("/api/v1/auth/register",json={"email":"other@legacy.local","password":"test-password123","name":"New User","role":"customer"})
                self.assertEqual(r.status_code,201,r.text)
                self.assertGreater(r.json()["user"]["id"],44)
            with db.transaction(True) as conn:
                next_order=db.insert(conn,"INSERT INTO orders(customer_id,restaurant_id,status,created_at,payload,code_digest,code_secret,idempotency) VALUES(43,99,'placed',1,'{}','x','y','new-order')")
                self.assertGreater(next_order,7777)
            with self.assertRaisesRegex(ValueError,"Target is not empty"):
                copy_data(path)
            self.assertEqual(before,hashlib.sha256(path.read_bytes()).hexdigest())

    def test_wrong_key_fails_before_import(self):
        from unittest.mock import patch
        with tempfile.TemporaryDirectory() as folder, isolated_postgres():
            path=Path(folder)/"legacy.sqlite3";make_legacy(path,b"k"*32)
            with patch.dict("os.environ",{"SWAD_HANDOVER_SECRET":"incorrect-secret-"*3}):
                with self.assertRaisesRegex(ValueError,"cannot reproduce"):
                    copy_data(path)
            db.initialize()
            with db.transaction() as conn:
                self.assertEqual(db.one(conn,"SELECT count(*) n FROM users")["n"],0)
