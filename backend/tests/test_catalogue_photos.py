"""Verified public partner photos in all customer catalogue projections."""
import base64
import io

import pytest
from fastapi import HTTPException
from fastapi.testclient import TestClient
from PIL import Image

from app.connected import db
from app.connected.photos import jpeg_content, PATH
from app.connected.security import create_user
from app.main import create_app
from tests.postgres_fixture import isolated_postgres

ROOT = "/api/v1"


def png(color, size=(1800, 900)):
    buffer = io.BytesIO()
    Image.new("RGB", size, color).save(buffer, "PNG")
    return "data:image/png;base64," + base64.b64encode(buffer.getvalue()).decode()


def test_real_raster_normalized_and_invalid_rejected():
    content = jpeg_content(png("red"))
    with Image.open(io.BytesIO(content)) as decoded:
        assert decoded.format == "JPEG"
        assert decoded.size == (1200, 600)
        assert not decoded.getexif()
    with pytest.raises(HTTPException):
        jpeg_content("data:image/png;base64,ZmFrZQ==")
    with pytest.raises(HTTPException):
        jpeg_content(png("red").replace("image/png", "image/jpeg"))
    with pytest.raises(HTTPException):
        jpeg_content(png("red", (6000, 3400)))


def test_partner_photos_reflected_in_customer_catalogue():
    with isolated_postgres():
        with TestClient(create_app()) as client:
            def auth(role, name, register=True):
                response = client.post(ROOT + "/auth/" + ("register" if register else "login"),
                    json={"role": role, "email":name+"@photos.test", "name":name, "password":"TestPassword123",
                          "restaurant_name":name+" Kitchen"})
                assert response.status_code in (200, 201), response.text
                return {"Authorization": "Bearer "+response.json()["access_token"]}

            def state(role, headers):
                r = client.get(ROOT + "/" + role + "/state", headers=headers)
                assert r.status_code == 200, r.text
                return r.json()

            def command(role, headers, action, args, status=200):
                r = client.post(ROOT + "/" + role + "/actions/" + action, headers=headers, json={"args":args})
                assert r.status_code == status, r.text
                return r.json().get("state")

            with db.transaction(True) as tx:
                create_user(tx,"admin@photos.test","Admin","TestPassword123","admin")
            admin = auth("admin","admin",False)
            partner = auth("partner","partner")
            other = auth("partner","other")
            customer = auth("customer","customer")
            p = state("partner",partner)
            rid = p["restaurantId"]
            profile = {**p["p"], "city":"Vijayawada", "area":"Benz Circle", "street":"Test Street",
                       "pin":"520010", "fssaiNumber":"TEST", "logo":png("blue",(150,150))}
            saved = command("partner",partner,"saveProfile",[profile])["p"]
            logo = saved["logo"]
            assert logo.startswith(PATH)
            assert state("customer",customer)["catalogue"] == []  # approval not bypassed
            command("admin",admin,"verifyRestaurantDocuments",[rid])
            command("admin",admin,"approveRestaurant",[rid])
            command("partner",partner,"setAccepting",[True])

            dish = dict(id=0,n="Protein Paneer Bowl",price=179,prep=15,sec="Bowls",veg=True,
                        best=True,on=True,protein=25,img=png("red"))
            created = command("partner",partner,"saveDish",[dish])["dishes"][0]
            photo = created["img"]
            assert photo.startswith(PATH)
            assert len(photo) == len(PATH) + 32
            response = client.get(photo)  # browser img requests are intentionally public
            assert response.status_code == 200
            assert response.headers["content-type"] == "image/jpeg"
            assert response.headers["cache-control"] == "public, max-age=300"
            assert response.headers["x-content-type-options"] == "nosniff"
            assert response.content == jpeg_content(dish["img"])

            restaurant = state("customer",customer)["catalogue"][0]
            restaurant_id = restaurant["id"]
            assert restaurant["img"] == photo  # first available dish photo when no cover
            assert restaurant["logo"] == logo
            assert restaurant["menu"][0]["img"] == photo
            assert restaurant["menu"][0]["protein"] == 25
            assert restaurant["menu"][0]["price"] == 179
            search = client.get(ROOT+"/customer/restaurants", params={"city":"Vijayawada","q":"Paneer"}, headers=customer)
            assert search.json()[0]["menu"][0]["img"] == photo
            page = client.get(ROOT+"/customer/catalogue/page", params={"city":"Vijayawada"}, headers=customer)
            assert page.json()["items"][0]["menu"][0]["img"] == photo
            detail = client.get(ROOT+"/customer/restaurants/"+restaurant_id, headers=customer)
            assert detail.json()["menu"][0]["img"] == photo

            # A cover overrides the fallback. Re-saving the validated URL is allowed.
            updated = command("partner",partner,"saveProfile",[{**saved,"cover":png("green")}])["p"]
            cover = updated["cover"]
            assert cover.startswith(PATH) and cover != photo
            cover_again = command("partner",partner,"saveProfile",[updated])
            assert cover_again["approved"] and cover_again["p"]["cover"] == cover
            assert state("customer",customer)["catalogue"][0]["img"] == cover

            # Cross-restaurant references and wrong-role writes must fail.
            command("partner",other,"saveDish",[{**dish,"img":photo}],404)
            command("partner",customer,"saveDish",[dish],403)
            command("partner",partner,"saveDish",[{**dish,"img":"data:image/png;base64,ZmFrZQ=="}],422)
            assert len(state("partner",partner)["dishes"]) == 1

            # New photo gets a fresh URL; duplicate content within the same restaurant is reused.
            second = command("partner",partner,"saveDish",[{**dish,"n":"Second bowl"}])["dishes"][1]
            assert second["img"] == photo
            changed = command("partner",partner,"saveDish",[{**created,"img":png("purple")}])["dishes"][0]
            assert changed["img"] != photo
            assert state("customer",customer)["catalogue"][0]["menu"][0]["img"] == changed["img"]
            assert client.get(photo).status_code == 200  # second dish still references it
            command("partner",partner,"deleteDish",[second["id"]])
            assert client.get(photo).status_code == 404
            cleared=command("partner",partner,"saveDish",[{**changed,"img":""}])["dishes"][0]
            assert cleared["img"] == ""
            assert cleared["displayImg"] == "/api/v1/food/paneer-bowl.webp"
            fallback=state("customer",customer)["catalogue"][0]["menu"][0]
            assert fallback["img"] == cleared["displayImg"] and fallback["imageSource"]=="illustrative"
            assert client.get(changed["img"]).status_code == 404

            # Existing inline image data remains readable even before a merchant resaves it.
            with db.transaction(True) as tx:
                legacy = db.load(db.one(tx,"SELECT data FROM dishes WHERE id=?",(created["id"],))["data"])
                legacy["img"] = png("yellow",(40,40))
                tx.execute("UPDATE dishes SET data=? WHERE id=?",(db.dump(legacy),created["id"]))
            assert state("customer",customer)["catalogue"][0]["menu"][0]["img"] == legacy["img"]

        # Durable storage remains available in a fresh app process/lifespan.
        with TestClient(create_app()) as reopened:
            assert reopened.get(cover).status_code == 200
            assert reopened.get(logo).status_code == 200
