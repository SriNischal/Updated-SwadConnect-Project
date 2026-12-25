"""Browser smoke for Phase 4 customer operations.

Runs against a disposable staging/test account with a PLACED order that may be
cancelled. Never use a real order. The script creates a support ticket and
cancels the specified order. Credentials are supplied through environment vars.
"""
import argparse,os
from playwright.sync_api import sync_playwright,expect

def run(browser,base,oid):
    page=browser.new_page(viewport={"width":390,"height":844},accept_downloads=True)
    errors=[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def go(path):
        page.goto(base+path,wait_until="domcontentloaded")
        expect(page.locator(".connected-bar")).to_be_visible(timeout=20000)
        expect(page.locator(".connected-auth")).to_have_count(0)
    def widths():
        for w in (320,390,768,1440):
            page.set_viewport_size({"width":w,"height":844})
            page.wait_for_timeout(100)
            overflow=page.evaluate("document.documentElement.scrollWidth-window.innerWidth")
            assert overflow<=2,(page.url,w,overflow)
        page.set_viewport_size({"width":390,"height":844})
    page.goto(base+"/",wait_until="domcontentloaded")
    expect(page.get_by_role("heading",name="Sign in to SwadConnect")).to_be_visible(timeout=20000)
    page.get_by_label("Email address").fill(os.environ["SWAD_QA_EMAIL"])
    page.get_by_label("Password",exact=True).fill(os.environ["SWAD_QA_PASSWORD"])
    page.get_by_role("button",name="Sign in",exact=True).click()
    expect(page.locator(".connected-bar")).to_be_visible(timeout=20000)
    go("/orders/"+str(oid))
    expect(page.get_by_role("button",name="Order summary & payment")).to_be_visible(timeout=20000)
    widths()
    page.get_by_role("button",name="Order summary & payment").click()
    expect(page.get_by_text("Pay on delivery",exact=True)).to_be_visible(timeout=10000)
    widths()
    with page.expect_download() as d:
        page.get_by_role("button",name="Download summary").click()
    assert d.value.suggested_filename==f"SwadConnect-order-{oid}.txt"
    page.get_by_role("button",name="Close",exact=True).click()
    page.get_by_role("link",name="Report an issue").click()
    expect(page.get_by_label("Order ID (optional, including older orders)")).to_have_value(str(oid))
    page.get_by_label("Describe the issue").fill("QA: test customer support history")
    page.get_by_role("button",name="Submit support request").click()
    expect(page.get_by_text("submitted. Check its status below.",exact=False)).to_be_visible(timeout=15000)
    expect(page.get_by_text("QA: test customer support history",exact=True)).to_be_visible(timeout=15000)
    widths()
    go("/orders/"+str(oid))
    page.get_by_role("button",name="Cancel order",exact=True).click()
    page.get_by_role("combobox",name="Cancellation reason").select_option("Change of plans")
    page.get_by_role("button",name="Confirm cancellation").click()
    expect(page.get_by_text(f"Order #{oid} has been cancelled.")).to_be_visible(timeout=15000)
    page.get_by_role("button",name="Done",exact=True).click()
    expect(page.get_by_role("heading",name="Order cancelled")).to_be_visible(timeout=15000)
    go("/account/services/security")
    expect(page.get_by_role("button",name="Change password")).to_be_visible(timeout=10000)
    widths()
    page.get_by_role("button",name="Change password").click()
    expect(page.get_by_label("Current password")).to_be_visible()
    widths()
    page.get_by_role("button",name="Cancel",exact=True).click()
    go("/account/services/receipts")
    expect(page.get_by_role("button",name="View summary").first).to_be_visible(timeout=15000)
    widths()
    go("/account/services/refunds")
    expect(page.get_by_role("button",name="Payment & refund status").first).to_be_visible(timeout=15000)
    widths()
    assert not errors,errors
    print("Customer Phase 4 browser smoke passed: login, order detail, receipt download, support, cancellation, security, receipt and refund history, responsive widths.")
    page.close()

if __name__=="__main__":
    p=argparse.ArgumentParser()
    p.add_argument("--base",default="http://127.0.0.1:5184")
    p.add_argument("--order",type=int,required=True)
    p.add_argument("--chromium")
    p.add_argument("--confirm-test-order",action="store_true",required=True)
    p.add_argument("--container-browser",action="store_true")
    a=p.parse_args()
    with sync_playwright() as pw:
        options={}
        if a.chromium:options["executable_path"]=a.chromium
        if a.container_browser:options["args"]=["--no-sandbox","--disable-dev-shm-usage","--single-process","--no-zygote"]
        browser=pw.chromium.launch(**options)
        try:run(browser,a.base.rstrip("/"),a.order)
        finally:browser.close()
