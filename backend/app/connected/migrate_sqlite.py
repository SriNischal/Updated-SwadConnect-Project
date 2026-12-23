"""One-time offline SQLite -> PostgreSQL copy. Source is always opened read-only.

Run with API and workers stopped. Target must be empty (apart from bootstrap settings).
Data is copied in FK order and committed only after row counts and key checks pass.
"""
import argparse
import hashlib
import hmac
import os
import sqlite3
from pathlib import Path
import psycopg
from psycopg import sql
from .db import BACKEND_DIR, initialize, get_pool, shutdown, dump, DEFAULT_SETTINGS

# FK parents precede children. This list includes every v4 application table.
TABLES=(
    "users","sessions","restaurants","dishes","rider_profiles","customer_profiles",
    "addresses","favourites","orders","order_events","delivery_rejections","ratings",
    "restaurant_resources","tickets","notifications","platform_settings","audit_log",
    "settlements","cash_records","feature_requests","feature_submission_keys",
    "feature_preferences","dish_inventory","stock_reservations","platform_coupons",
    "coupon_redemptions","verified_phones","otp_challenges","payment_intents",
    "payment_events","rider_locations","push_devices","push_queue",
)
IDENTITIES={
    "users":"id","restaurants":"id","dishes":"id","orders":"id","order_events":"id",
    "restaurant_resources":"id","tickets":"id","notifications":"id","audit_log":"id",
    "cash_records":"id","feature_requests":"id","addresses":"added_seq",
}
BASE_TABLES=set(TABLES[:19])
CLOSED=("delivered","cancelled","rejected")


def check_key(source, source_path, source_key=None):
    """Check the existing key before writing anything; never print its bytes."""
    configured=os.environ.get("SWAD_HANDOVER_SECRET","")
    target=Path(os.environ.get("SWAD_HANDOVER_KEY_FILE",str(BACKEND_DIR/"data"/"swadconnect.handover.key")))
    source_path_key=Path(source_key) if source_key else source_path.with_suffix(".handover.key")
    old=source_path_key.read_bytes() if source_path_key.is_file() else None
    if source_key and old is None:raise ValueError("The supplied source handover key file does not exist")
    target_exists=target.is_file()
    target_key=target.read_bytes() if target_exists else None
    selected=configured.encode() if configured else (old or target_key)
    if old and selected!=old and not configured:
        raise ValueError("Source and destination handover keys differ; use an empty destination key path.")
    if not configured and target_exists and old and target_key!=old:
        raise ValueError("Destination handover key differs from source. It was not overwritten.")
    if selected is not None and len(selected)<32:
        raise ValueError("Handover key must be at least 32 bytes.")
    for row in source.execute("SELECT code_secret,code_digest FROM orders WHERE status NOT IN ('delivered','cancelled','rejected')"):
        if selected is None:raise ValueError("Active orders require the original .handover.key file or SWAD_HANDOVER_SECRET.")
        nonce,digest=row
        code=f'{int.from_bytes(hmac.new(selected,nonce.encode(),hashlib.sha256).digest()[:4],"big")%10000:04d}'
        if not hmac.compare_digest(hashlib.sha256((nonce+code).encode()).hexdigest(),digest):
            raise ValueError("The current handover key cannot reproduce an active order's delivery code.")
    return target,selected if not configured and not target_exists else None


def install_key(target,key):
    if key is None:return
    target.parent.mkdir(parents=True,exist_ok=True)
    try:
        with os.fdopen(os.open(target,os.O_WRONLY|os.O_CREAT|os.O_EXCL,0o600),"wb") as f:f.write(key)
    except FileExistsError:
        if target.read_bytes()!=key:raise ValueError("Destination key appeared during migration and does not match.")


def table_count(conn, table):
    return conn.execute(sql.SQL("SELECT count(*) AS n FROM {}").format(sql.Identifier(table))).fetchone()["n"]


def copy_data(sqlite_path, source_key=None):
    """
    Return row counts. Refuse to merge with pre-existing target data.
    No source updates, even if target verification or COPY fails.
    """
    source_path=Path(sqlite_path).expanduser().resolve(strict=True)
    if not source_path.is_file():raise ValueError("Select a SQLite database file.")
    source=sqlite3.connect(source_path.as_uri()+"?mode=ro",uri=True)
    try:
        source.execute("BEGIN")
        version=source.execute("PRAGMA user_version").fetchone()[0]
        if version not in (3,4):raise ValueError("Expected SwadConnect SQLite schema version 3 or 4.")
        available={t[0] for t in source.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")}
        required=set(TABLES) if version==4 else BASE_TABLES
        if required-available or available-set(TABLES):raise ValueError("Unexpected SQLite table layout. Migration stopped without changing data.")
        checks=source.execute("PRAGMA quick_check").fetchall()
        if checks!=[("ok",)] or source.execute("PRAGMA foreign_key_check").fetchone():
            raise ValueError("Source SQLite integrity/foreign-key check failed.")
        target_key,key=check_key(source,source_path,source_key)
        initialize()
        counts={}
        with get_pool().connection() as conn:
            # An exclusive maintenance operation; startup/worker processes should be stopped.
            conn.execute(sql.SQL("LOCK TABLE {} IN ACCESS EXCLUSIVE MODE").format(sql.SQL(",").join(map(sql.Identifier,TABLES))))
            for table in TABLES:
                if table!="platform_settings" and table_count(conn,table):
                    raise ValueError("Target is not empty. Use a new database; migration never merges or deletes existing app data.")
            settings=conn.execute("SELECT data FROM platform_settings WHERE id=1").fetchone()
            if settings and settings["data"]!=dump(DEFAULT_SETTINGS):
                raise ValueError("Target platform settings have been changed; use a fresh database.")
            if "platform_settings" in available:conn.execute("DELETE FROM platform_settings")
            for table in TABLES:
                if table not in available:continue
                cols=[r[1] for r in source.execute(f'PRAGMA table_info("{table}")')]
                dest={r["column_name"] for r in conn.execute("SELECT column_name FROM information_schema.columns WHERE table_schema=current_schema() AND table_name=%s",(table,))}
                if not cols or not set(cols)<=dest:raise ValueError(f"Source column mismatch in {table}")
                # Keep old insertion order for address list; destination generates added_seq.
                select=f'SELECT * FROM "{table}"'+(" ORDER BY rowid" if table=="addresses" else "")
                cursor=source.execute(select)
                copied=0
                statement=sql.SQL("COPY {} ({}) FROM STDIN").format(sql.Identifier(table),sql.SQL(",").join(map(sql.Identifier,cols)))
                with conn.cursor().copy(statement) as copy:
                    for row in cursor:
                        copy.write_row(row);copied+=1
                actual=table_count(conn,table)
                expected=source.execute(f'SELECT COUNT(*) FROM "{table}"').fetchone()[0]
                if actual!=copied or copied!=expected:raise RuntimeError(f"Row-count verification failed for {table}")
                counts[table]=copied
            # Transactional RESTART WITH (not setval) ensures generated IDs exceed imported IDs.
            for table,column in IDENTITIES.items():
                maximum=conn.execute(sql.SQL("SELECT max({}) AS n FROM {}").format(sql.Identifier(column),sql.Identifier(table))).fetchone()["n"]
                start=7001 if table=="orders" else 1
                next_id=max(start,(maximum or 0)+1)
                conn.execute(sql.SQL("ALTER TABLE {} ALTER COLUMN {} RESTART WITH {}").format(sql.Identifier(table),sql.Identifier(column),sql.Literal(next_id)))
            if table_count(conn,"platform_settings")!=1:raise ValueError("Invalid source platform settings.")
            install_key(target_key,key)
        return counts
    finally:
        source.close()
        shutdown()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sqlite",required=True,help="Path to the original or backed-up swadconnect.sqlite3")
    parser.add_argument("--source-key",help="Optional path to original .handover.key if not next to SQLite")
    args=parser.parse_args()
    try:counts=copy_data(args.sqlite,args.source_key)
    except (ValueError,sqlite3.Error,OSError,psycopg.Error) as exc:
        # Never emit a PostgreSQL COPY error containing row data.
        message=str(exc) if isinstance(exc,ValueError) else type(exc).__name__
        raise SystemExit("Migration stopped; source unchanged and import rolled back: "+message) from None
    print("Migration committed. Per-table row counts:")
    for table,count in counts.items():print(f"  {table}: {count}")
    print("Start the API and verify accounts/orders before removing any legacy backup.")

if __name__=="__main__":main()
