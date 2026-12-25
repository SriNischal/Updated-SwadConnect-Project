"""Durable, independent worker for bounded, idempotent housekeeping.

The Postgres queue survives Redis and worker loss. Claims use short READ COMMITTED
transactions, SKIP LOCKED, fencing tokens, capped retries and leases. Run multiple workers
if desired; only one claims a given job. Financial operations are deliberately not queued.
"""
import logging
import time
import uuid
from contextlib import contextmanager
from .db import get_pool,DB,now,one,rows,initialize,shutdown

log=logging.getLogger("swad.task_worker")
LEASE_MS=120000
MAX_ATTEMPTS=5
INTERVAL_MS=60000
BATCH=500

@contextmanager
def job_transaction():
    with get_pool().connection() as conn:
        conn.execute("SET TRANSACTION ISOLATION LEVEL READ COMMITTED")
        yield DB(conn,True)

def schedule(t=None):
    t=now() if t is None else t
    key=f"maintenance:{t//INTERVAL_MS}"
    with job_transaction() as db:
        db.execute("""INSERT INTO background_jobs(job_key,kind,available_at,created_at)
            VALUES(?,'maintenance',?,?) ON CONFLICT(job_key) DO NOTHING""",(key,t,t))

def claim(t=None):
    t=now() if t is None else t
    token=uuid.uuid4().hex
    with job_transaction() as db:
        db.execute("""UPDATE background_jobs SET status='dead',finished_at=?,last_error='lease_expired',lease_token=NULL
            WHERE status='running' AND lease_until<=? AND attempts>=?""",(t,t,MAX_ATTEMPTS))
        return one(db,"""WITH candidate AS (
            SELECT id FROM background_jobs WHERE (status='pending' AND available_at<=?)
            OR (status='running' AND lease_until<=? AND attempts<?)
            ORDER BY available_at,id LIMIT 1 FOR UPDATE SKIP LOCKED
            ) UPDATE background_jobs j SET status='running',attempts=j.attempts+1,
               lease_until=?,lease_token=? FROM candidate c WHERE j.id=c.id RETURNING j.*""",
            (t,t,MAX_ATTEMPTS,t+LEASE_MS,token))

def maintenance():
    from .phase3 import release_due_schedules
    release_due_schedules()
    from .partner_ops import expire_due_orders
    expire_due_orders()
    t=now()
    # Bounded batches keep cleanup transactions small. Re-run safely after a crash.
    with job_transaction() as db:
        db.execute("""DELETE FROM push_devices WHERE token IN (
          SELECT d.token FROM push_devices d LEFT JOIN sessions s ON s.digest=d.session_digest
          WHERE s.digest IS NULL OR s.expires<=? LIMIT ?)""",(t,BATCH))
        db.execute("""DELETE FROM sessions WHERE digest IN (
          SELECT digest FROM sessions WHERE expires<=? ORDER BY expires LIMIT ?)""",(t,BATCH))
        db.execute("""DELETE FROM otp_challenges WHERE id IN (
          SELECT id FROM otp_challenges WHERE expires<? ORDER BY expires LIMIT ?)""",(t-86400000,BATCH))
        db.execute("""DELETE FROM background_jobs WHERE id IN (
          SELECT id FROM background_jobs WHERE status='done' AND finished_at<? ORDER BY id LIMIT ?)""",
          (t-7*86400000,BATCH))

def finish(job,error=None,t=None):
    t=now() if t is None else t
    terminal=not error or job["attempts"]>=MAX_ATTEMPTS
    status="done" if not error else "dead" if terminal else "pending"
    with job_transaction() as db:
        return db.execute("""UPDATE background_jobs SET status=?,available_at=?,finished_at=?,
            last_error=?,lease_token=NULL,lease_until=0 WHERE id=? AND status='running' AND lease_token=?""",
            (status,t+min(300000,1000*2**job["attempts"]),t if terminal else None,error,job["id"],job["lease_token"])).rowcount==1

def run_once():
    schedule()
    job=claim()
    if not job:return False
    try:
        if job["kind"]!="maintenance":raise ValueError("Unknown job kind")
        maintenance()
    except Exception as exc:
        # Do not persist provider responses, credentials, SQL, or user data in errors.
        log.warning("Job %s failed (%s)",job["id"],type(exc).__name__)
        finish(job,type(exc).__name__)
    else:finish(job)
    return True

def main():
    logging.basicConfig(level=logging.INFO)
    initialize()
    log.info("SwadConnect background worker ready")
    try:
        while True:
            try:time.sleep(.1 if run_once() else 2)
            except Exception as exc:
                log.warning("Queue unavailable (%s); retrying",type(exc).__name__)
                time.sleep(5)
    except KeyboardInterrupt:pass
    finally:shutdown()

if __name__=="__main__":main()
