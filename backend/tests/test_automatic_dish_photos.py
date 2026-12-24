"""Shared deterministic photo fallbacks, no database image copies."""
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from app.connected.dish_images import FOOD_DIR, FOOD_PREFIX, PLACEHOLDER, dish_photo, matched_asset
from app.connected import db
from app.connected.security import create_user
from app.main import create_app
from tests.postgres_fixture import isolated_postgres

ROOT="/api/v1"


@pytest.mark.parametrize("name,section,veg,asset",[
    ("Hyderabadi Chicken Dum Biriyani","Biryanis",False,"biryani"),
    ("Mutton Biryani","Biryani",False,"mutton-biryani"),
    ("Egg Biryani","Biryani",False,"egg-biryani"),
    ("Royyala biryani","Biryani",False,"prawn-biryani"),
    ("Fish Biriyani","Biryani",False,"fish-biryani"),
    ("Paneer Biryani","Rice",True,"paneer-biryani"),
    ("Mushroom biryani","Rice",True,"mushroom-biryani"),
    ("Non-veg biryani","Rice",False,"biryani"),
    ("Biryani","Rice",True,"veg-biryani"),
    ("House Special","Biryani",True,"veg-biryani"),
    ("MASALA DOSA","Breakfast",True,"dosa"),
    ("Idly & Vada","Breakfast",True,"idli-vada"),
    ("Medu Vada","Breakfast",True,"medu-vada"),
    ("Uttapam","Breakfast",True,"uttapam"),
    ("Poori Masala","Breakfast",True,"poori-masala"),
    ("Pulihora","Rice",True,"pulihora"),
    ("Veg Fried Rice","Chinese",True,"veg-fried-rice"),
    ("Chicken Fried Rice","Chinese",False,"chicken-fried-rice"),
    ("Egg Fried Rice","Chinese",False,"egg-fried-rice"),
    ("Chicken Hakka Noodles","Chinese",False,"chicken-noodles"),
    ("Egg noodles","Chinese",False,"egg-noodles"),
    ("Gobi Manchurian","Starters",True,"gobi-manchurian"),
    ("Chicken 65","Starter",False,"chicken-65"),
    ("Paneer Tikka","Starter",True,"paneer-tikka"),
    ("Paneer Butter Masala","Curry",True,"paneer-butter-masala"),
    ("Palak Paneer","Curry",True,"palak-paneer"),
    ("Kadai Paneer","Curry",True,"kadai-paneer"),
    ("Dal Makhani","Curry",True,"dal-makhani"),
    ("Chicken Curry","Curry",False,"chicken-curry"),
    ("Fish Pulusu","Curry",False,"fish-curry"),
    ("Egg Curry","Curry",False,"egg-curry"),
    ("Veg Pizza","Pizza",True,"veg-pizza"),
    ("Chicken Burger","Burger",False,"chicken-burger"),
    ("Veg Momos","Momos",True,"veg-momos"),
    ("Chicken Momos","Momos",False,"chicken-momos"),
    ("Protein Paneer Bowl","Bowls",True,"paneer-bowl"),
    ("Plain rice","Rice",True,"plain-rice"),
    ("Masala Chai","Beverages",True,"chai"),
    ("Gulab Jamun","Sweets",True,"gulab-jamun"),
    ("Jalebi","Sweets",True,"jalebi"),
    ("House Secret Recipe","Specials",True,PLACEHOLDER),
    ("Lamb and Chicken Biryani","Rice",False,PLACEHOLDER),
    ("Chicken Biryani","Biryani",True,PLACEHOLDER),
    ("Non-veg Thali","Meals",False,PLACEHOLDER),
    ("Prawn Fried Rice","Chinese",False,PLACEHOLDER),
    ("Unknown", "Starters", False,PLACEHOLDER),
])
def test_library_name_matching(name,section,veg,asset):
    assert matched_asset(name,section,veg)==asset
    result=dish_photo({"n":name,"sec":section,"veg":veg,"img":""})
    assert result["img"]==FOOD_PREFIX+asset+".webp"
    assert result["imageSource"]==("placeholder" if asset==PLACEHOLDER else "illustrative")
    with Image.open(FOOD_DIR/(asset+".webp")) as image:
        assert image.format=="WEBP" and image.width>=200 and image.height>=200
        image.verify()


def test_all_library_files_are_real_webp():
    assets=list(FOOD_DIR.glob("*.webp"))
    assert len(assets)>=70
    for path in assets:
        with Image.open(path) as image:
            assert image.format=="WEBP" and image.width>=200 and image.height>=200,path.name
            image.verify()


def test_uploaded_and_existing_legacy_images_win():
    for path in ("https://example.test/own-dish.webp","/api/v1/catalogue-images/"+"a"*32,"data:image/png;base64,xxx"):
        assert dish_photo({"n":"Chicken Biryani","veg":False,"img":path})=={"img":path,"imageSource":"restaurant"}
    assert dish_photo({"n":"Old dish","img":"/food/dosa.webp"})=={"img":FOOD_PREFIX+"dosa.webp","imageSource":"illustrative"}


def test_manual_import_legacy_and_both_roles_share_projection():
    with isolated_postgres(),TestClient(create_app()) as c:
        with db.transaction(True) as tx:
            create_user(tx,"admin@auto-images.test","Admin","TestPassword123","admin")
        def sign(role,name,register=True):
            r=c.post(ROOT+"/auth/"+("register" if register else "login"),json={"role":role,"email":name+"@auto-images.test","password":"TestPassword123","name":name,"restaurant_name":"Photo Kitchen"})
            assert r.status_code in (200,201),r.text
            return {"Authorization":"Bearer "+r.json()["access_token"]}
        partner=sign("partner","partner")
        customer=sign("customer","customer")
        admin=sign("admin","admin",False)
        def get(role,h):
            r=c.get(ROOT+"/"+role+"/state",headers=h);assert r.status_code==200,r.text;return r.json()
        def command(role,h,name,*args):
            r=c.post(ROOT+"/"+role+"/actions/"+name,json={"args":list(args)},headers=h)
            assert r.status_code==200,r.text
            return r.json()["state"]
        p=get("partner",partner)
        rid=p["restaurantId"]
        command("partner",partner,"saveProfile",{**p["p"],"city":"Vijayawada","area":"Benz Circle","street":"Test Street","pin":"520010","fssaiNumber":"TEST"})
        base={"id":0,"price":179,"prep":15,"sec":"Menu","veg":True,"best":False,"on":True}
        manual=command("partner",partner,"saveDish",{**base,"n":"Masala Dosa"})["dishes"][0]
        assert manual["img"]=="" and manual["displayImg"]==FOOD_PREFIX+"dosa.webp"
        imported=command("partner",partner,"importDishes",[
            {**base,"n":"Chicken biriyani","veg":False},
            {**base,"n":"Paneer Butter Masala","protein":30},
            {**base,"n":"Mystery Special"},
            {**base,"n":"Vegetable fried rice","img":"https://example.test/merchant-photo.webp"},
        ])["dishes"]
        assert [d["displayImg"] for d in imported[1:]]==[FOOD_PREFIX+"biryani.webp",FOOD_PREFIX+"paneer-butter-masala.webp",FOOD_PREFIX+PLACEHOLDER+".webp","https://example.test/merchant-photo.webp"]
        assert get("customer",customer)["catalogue"]==[]  # approval remains required
        assert all(d["img"]=="" for d in imported[:4])
        # A legacy record with a blank image needs no database migration.
        with db.transaction(True) as tx:
            db.insert(tx,"INSERT INTO dishes(public_id,restaurant_id,data) VALUES(?,?,?)",("legacy-image-dish",rid,db.dump({**base,"n":"Idli","img":""})))
            assert db.one(tx,"SELECT count(*) n FROM catalogue_photos")["n"]==0
        preview_request={"dishes":[{"name":"Chicken biriyani","veg":False},{"name":"Mystery Special","veg":True}]}
        u=ROOT+"/partner/menu/photo-matches"
        assert c.post(u,json=preview_request).status_code==401
        assert c.post(u,json=preview_request,headers=customer).status_code==403
        preview=c.post(u,json=preview_request,headers=partner)
        assert preview.status_code==200,preview.text
        assert preview.json()["items"]==[{"img":FOOD_PREFIX+"biryani.webp","imageSource":"illustrative"},{"img":FOOD_PREFIX+PLACEHOLDER+".webp","imageSource":"placeholder"}]
        command("admin",admin,"verifyRestaurantDocuments",rid)
        command("admin",admin,"approveRestaurant",rid)
        command("partner",partner,"setAccepting",True)
        pp=get("partner",partner)["dishes"]
        catalogue=get("customer",customer)["catalogue"]
        assert len(catalogue)==1
        assert catalogue[0]["img"]=="https://example.test/merchant-photo.webp" # real image first
        public=catalogue[0]["menu"]
        assert [(x["n"],x["displayImg"],x["imageSource"]) for x in pp]==[(x["name"],x["img"],x["imageSource"]) for x in public]
        assert pp[-1]["displayImg"]==FOOD_PREFIX+"idli.webp"
        for path in (FOOD_PREFIX+"dosa.webp",FOOD_PREFIX+"biryani.webp",FOOD_PREFIX+PLACEHOLDER+".webp"):
            response=c.get(path)
            assert response.status_code==200 and response.headers["content-type"].startswith("image/webp")
            assert response.headers["cache-control"]=="public, max-age=86400"
        r=c.get(ROOT+"/customer/catalogue/page?city=Vijayawada",headers=customer)
        assert r.json()["items"][0]["menu"]==public
        r=c.get(ROOT+"/customer/restaurants/"+catalogue[0]["id"],headers=customer)
        assert r.json()["menu"]==public
        # Renaming a dish changes only the matched photo, not a merchant's raw photo.
        updated=command("partner",partner,"saveDish",{**pp[0],"n":"Medu Vada"})["dishes"][0]
        assert updated["img"]=="" and updated["displayImg"]==FOOD_PREFIX+"medu-vada.webp"
        assert get("customer",customer)["catalogue"][0]["menu"][0]["img"]==updated["displayImg"]
