"""Live UI smoke test against a fresh isolated test database.
Run with backend + all four Vite apps. Seed admin credentials before execution.
"""
import argparse
from playwright.sync_api import sync_playwright, expect

PORTS={"admin":5181,"partner":5182,"rider":5183,"customer":5184}
PASSWORD="testpassword123"

def url(role,path=""):return f"http://localhost:{PORTS[role]}/{path}"
def go(p,role,path=""):p.goto(url(role,path),wait_until="domcontentloaded")
def click(p,name,exact=True):p.get_by_role("button",name=name,exact=exact).click()
def field(p,name,value):p.get_by_label(name,exact=True).fill(value)
def visible(p,name):expect(p.get_by_text(name,exact=False).first).to_be_visible(timeout=15000)
def wait_saved(p):expect(p.locator(".connected-bar")).to_contain_text("Saved to SwadConnect",timeout=12000)

def run(browser):
    contexts={};pages={};errors=[]
    for role,w in [("admin",1440),("partner",390),("customer",390),("rider",390)]:
        ctx=browser.new_context(viewport={"width":w,"height":900},color_scheme="light")
        p=ctx.new_page();p.on("pageerror",lambda e:errors.append(str(e)))
        contexts[role]=ctx;pages[role]=p
        go(p,role)
        expect(p.get_by_role("heading",name="Sign in to SwadConnect")).to_be_visible()
        if role!="admin":
            click(p,"Create an account");field(p,"Your name",role.title()+" UI")
            if role=="partner":field(p,"Restaurant name","UI Kitchen")
        field(p,"Email address",role+"@ui.test")
        field(p,"Password",PASSWORD)
        click(p,"Sign in" if role=="admin" else "Register")
        expect(p.locator(".connected-bar")).to_be_visible(timeout=15000)
        print("AUTH UI PASS",role,flush=True)
    a,r,c,d=pages["admin"],pages["partner"],pages["customer"],pages["rider"]
    go(r,"partner","profile")
    field(r,"Cuisines","South Indian")
    field(r,"FSSAI licence reference","UI-TEST-REF")
    field(r,"Street address","Test Street")
    field(r,"Area","Hauz Khas")
    field(r,"City","Delhi NCR")
    field(r,"Pincode","110016")
    click(r,"Save profile");wait_saved(r)
    go(r,"partner","menu")
    click(r,"Add dish");field(r,"Dish name","UI Paneer Bowl")
    field(r,"Price (₹)","179");field(r,"Protein (g per serving, optional)","25")
    click(r,"Save dish");visible(r,"UI Paneer Bowl")
    go(a,"admin","restaurants")
    visible(a,"UI Kitchen")
    a.on("dialog",lambda dialog:dialog.accept())
    click(a,"Mark reviewed");wait_saved(a)
    click(a,"Approve");wait_saved(a)
    go(r,"partner");click(r,"Accepting orders");wait_saved(r)
    go(c,"customer");visible(c,"UI Kitchen")
    print("PARTNER -> ADMIN -> CUSTOMER discovery UI PASS",flush=True)
    # Save mapped address using existing location sheet.
    c.get_by_role("button",name="Delivering to",exact=False).click()
    c.get_by_role("button",name="Enter address manually",exact=False).click()
    field(c,"House / flat / complete address","Flat 10")
    field(c,"City / town / village","Delhi NCR")
    field(c,"Area / locality","Hauz Khas")
    click(c,"Save address");wait_saved(c)
    # Verify the live restaurant detail uses the same catalogue.
    rid=c.locator("#kitchens .rcard").first.get_attribute("data-restaurant-id")
    go(c,"customer","r/"+rid)
    expect(c.locator(".dish")).to_have_count(1,timeout=15000)
    visible(c,"UI Paneer Bowl")
    go(c,"customer")
    # Add directly from a live recommendation.
    expect(c.locator("#suggested .suggested-food-card").first).to_be_visible()
    c.get_by_role("button",name="Add UI Paneer Bowl",exact=True).first.click()
    c.locator(".cartbar").click()
    expect(c.locator(".checkout-confirm button")).to_be_enabled(timeout=15000)
    c.locator(".checkout-confirm button").click()
    expect(c.locator(".delivery-code .code")).to_be_visible(timeout=15000)
    code=c.locator(".delivery-code .code").inner_text()
    assert len(code)==4
    go(r,"partner","orders")
    click(r,"Accept")
    r.get_by_role("button",name="15 min",exact=True).click()
    wait_saved(r)
    if r.get_by_label("Order status",exact=True).is_visible():r.get_by_label("Order status",exact=True).select_option("kitchen")
    else:r.get_by_role("button",name="In the kitchen",exact=False).click()
    r.get_by_role("button",name="Mark ready",exact=True).wait_for(timeout=10000)
    click(r,"Mark ready");wait_saved(r)
    go(d,"rider","profile")
    field(d,"City","Delhi NCR");click(d,"Save profile");wait_saved(d)
    go(a,"admin","riders")
    visible(a,"Rider UI")
    click(a,"Verify");wait_saved(a)
    go(d,"rider");click(d,"Go online");wait_saved(d)
    click(d,"Accept");wait_saved(d)
    click(d,"Reached restaurant");wait_saved(d)
    click(d,"Picked up order");wait_saved(d)
    click(d,"Reached customer");wait_saved(d)
    field(d,"Customer code",code);click(d,"Confirm delivery");wait_saved(d)
    expect(c.get_by_role("heading",name="Delivered. Enjoy your meal!")).to_be_visible(timeout=15000)
    go(a,"admin","orders");visible(a,"Delivered")
    print("CUSTOMER -> PARTNER -> RIDER -> CUSTOMER/ADMIN delivery UI PASS",flush=True)
    go(r,"partner","menu")
    expect(r.locator(".partner-dish-card")).to_have_count(1)
    click(r,"+ Add restaurant")
    field(r,"New restaurant name","Second UI Kitchen")
    click(r,"Register restaurant")
    expect(r.get_by_label("Select restaurant").locator("option")).to_have_count(2,timeout=12000)
    expect(r.locator(".partner-dish-card")).to_have_count(0)
    options=r.get_by_label("Select restaurant").locator("option").all()
    first=options[0].get_attribute("value")
    r.get_by_label("Select restaurant").select_option(first)
    expect(r.locator(".partner-dish-card")).to_have_count(1,timeout=12000)
    print("MULTI-RESTAURANT UI PASS",flush=True)
    for role,p in pages.items():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),role
    assert not errors,errors
    for ctx in contexts.values():ctx.close()
    print("ALL FOUR CONNECTED FRONTENDS PASSED",flush=True)

if __name__=="__main__":
    parser=argparse.ArgumentParser();parser.add_argument("--chromium");args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium)
        run(browser);browser.close()
