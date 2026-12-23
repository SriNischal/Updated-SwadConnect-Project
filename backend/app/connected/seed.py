"""Optional local sample data. Never use these accounts for a public deployment."""
import getpass
import json
from pathlib import Path
from .api import provision
from .db import initialize,transaction,one,dump,insert
from .domain import DEFAULT_PROFILE, DEFAULT_RIDER, DOCS
from .security import create_user

def seed(password):
    initialize()
    catalogue=json.loads(Path(__file__).with_name("sample_catalogue.json").read_text(encoding="utf-8"))
    with transaction(True) as db:
        if one(db,"SELECT 1 FROM users"):
            raise SystemExit("Sample seeding requires an empty database. Existing data was not changed.")
        users={}
        for role in ("admin","partner","customer","rider"):
            user=create_user(db,f"{role}@swad.local",f"Sample {role.title()}",password,role)
            users[role]=user
            if role!="partner":provision(db,user)
        for r in catalogue:
            p={**DEFAULT_PROFILE,"name":r["name"],"city":r["city"],"area":r["area"],"street":"Illustrative sample address","cuisines":", ".join(r["cuisines"]),"two":r["costForTwo"],"eta":r["eta"],"cover":r["img"],"veg":r.get("pureVeg",False),"coordinates":r.get("coordinates"),"fssaiNumber":"SAMPLE-ONLY-NOT-VERIFIED"}
            rid=insert(db,"INSERT INTO restaurants(public_id,owner_id,profile,status,accepting,docs_checked,sections) VALUES(?,?,?,'approved',1,1,?)",(r["id"],users["partner"]["id"],dump(p),dump(list(dict.fromkeys(d["section"] for d in r["menu"])))))
            for d in r["menu"]:
                data=dict(n=d["name"],price=d["price"],prep=15,sec=d["section"],veg=d["diet"]=="veg",diet=d["diet"],best=d.get("bestseller",False),on=True,desc=d["desc"],img=d.get("img",""),protein=d.get("protein"),kcal=d.get("kcal"),variants="\n".join(f"{a}, {b}" for a,b in d.get("variants",[])),addons="\n".join(f"{a}, {b}" for a,b in d.get("addons",[])))
                db.execute("INSERT INTO dishes(public_id,restaurant_id,data) VALUES(?,?,?)",(d["id"],rid,dump(data)))
        rp={**DEFAULT_RIDER,"name":"Sample Rider","city":"Delhi NCR"}
        db.execute("UPDATE rider_profiles SET profile=?,docs=?,kyc='verified' WHERE user_id=?",(dump(rp),dump({k:2 for k in DOCS}),users["rider"]["id"]))
    print(f"Loaded {len(catalogue)} sample kitchens. Log in as admin@swad.local, partner@swad.local, customer@swad.local or rider@swad.local using the password you entered.")

if __name__=="__main__":
    password=getpass.getpass("Choose a password for the four sample accounts (8+ characters): ")
    if password!=getpass.getpass("Confirm password: "):raise SystemExit("Passwords do not match")
    seed(password)
