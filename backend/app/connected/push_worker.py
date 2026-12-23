"""Optional process: python -m app.connected.push_worker.
Install firebase-admin in the backend environment and configure ADC.
Transactional outbox is deliberately at-least-once; generic alerts carry no private content.
"""
import time
from fastapi import HTTPException
from dotenv import load_dotenv
load_dotenv()
from .db import *
from . import providers

def process_batch(send):
    # Claim jobs with a time-limited lease so crashes can be retried.
    with transaction(True) as db:
        db.execute("DELETE FROM push_devices WHERE session_digest NOT IN (SELECT digest FROM sessions WHERE expires>?)",(now(),))
        db.execute("UPDATE push_queue SET status='skipped' WHERE status IN ('pending','sending') AND NOT EXISTS (SELECT 1 FROM push_devices d JOIN notifications n ON n.id=push_queue.notification_id WHERE d.token=push_queue.token AND d.user_id=n.user_id)")
        jobs=rows(db,"""SELECT q.notification_id,q.token,q.attempts,n.user_id FROM push_queue q
            JOIN notifications n ON n.id=q.notification_id JOIN push_devices d ON d.token=q.token AND d.user_id=n.user_id
            WHERE q.status IN ('pending','sending') AND q.retry_at<=? ORDER BY q.notification_id LIMIT 25 FOR UPDATE OF q SKIP LOCKED""",(now(),))
        for j in jobs:db.execute("UPDATE push_queue SET status='sending',attempts=attempts+1,retry_at=? WHERE notification_id=? AND token=?",(now()+120000,j["notification_id"],j["token"]))
    for j in jobs:
        with transaction() as db:
            valid=one(db,"SELECT 1 FROM push_devices d JOIN sessions s ON s.digest=d.session_digest JOIN users u ON u.id=d.user_id WHERE d.token=? AND d.user_id=? AND s.expires>? AND u.blocked=0",(j["token"],j["user_id"],now()))
        try:
            if valid:send(j["token"])
            status="sent" if valid else "skipped"
        except Exception:
            status="failed" if j["attempts"]>=4 else "pending"
        with transaction(True) as db:
            db.execute("UPDATE push_queue SET status=?,retry_at=? WHERE notification_id=? AND token=?",(status,now()+60000*(j["attempts"]+1),j["notification_id"],j["token"]))
    return len(jobs)

def main():
    if not providers.push_enabled():raise SystemExit("Configure Firebase project and service-account credentials first.")
    import firebase_admin
    from firebase_admin import messaging
    firebase_admin.initialize_app(options={"projectId":providers.env("FIREBASE_PROJECT_ID")})
    initialize()
    def send(token):
        messaging.send(messaging.Message(token=token,notification=messaging.Notification(title="SwadConnect",body="You have a new update. Open your app to view it.")))
    while True:
        try:count=process_batch(send)
        except HTTPException as exc:
            if exc.status_code not in (409,503):raise
            # Lease expiry allows another attempt; never blindly duplicate financial actions.
            time.sleep(2);continue
        time.sleep(1 if count else 4)

if __name__=="__main__":main()
