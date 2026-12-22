"""Responsive and functional Chromium QA for the LOCAL ADMIN DEMO only.

From the project root, start npm run dev:admin, install Python Playwright
and its Chromium browser, then run this script. A fresh browser context is
used for each test; the user's normal browser storage is not accessed.
"""
import argparse
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:5181/"
ROUTES = {'':'Dashboard','orders':'Orders','restaurants':'Restaurants','riders':'Riders','customers':'Customers','payouts':'Payouts','support':'Support','settings':'Settings'}
WIDTHS = [320,375,390,480,481,600,767,768,900,1024,1025,1088,1280,1440,1600]

def screenshot(page, directory, filename):
    if directory:
        directory.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(directory / filename), animations="disabled")

def run_layout(b, screenshot_dir, report_path):
    base = BASE
    routes = ROUTES
    widths = WIDTHS
    fails = []
    runs = 0
    for size,theme,ws in [('auto','light',widths),('extra','dark',widths),('comfortable','light',[320,768,1440]),('large','dark',[320,768,1440])]:
        c=b.new_context(viewport={'width':390,'height':844},color_scheme=theme)
        c.add_init_script(f"localStorage.setItem('swadconnect-display-size','{size}')")
        c.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
        page=c.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda m:errors.append(m.text) if m.type=='error' and not ('net::ERR_FAILED' in m.text or 'net::ERR_BLOCKED_BY_CLIENT' in m.text) else None)
        for w in ws:
            page.set_viewport_size({'width':w,'height':844 if w<768 else 1000})
            for path,title in routes.items():
                page.goto(base+path,wait_until='domcontentloaded');expect(page.locator('main h1')).to_have_text(title)
                # force layout after responsive rendering
                info=page.evaluate("""()=>({width:innerWidth,doc:document.documentElement.scrollWidth,tables:[...document.querySelectorAll('.admin-table .responsive-table')].filter(e=>e.clientWidth).map(e=>({client:e.clientWidth,scroll:e.scrollWidth,display:getComputedStyle(e.querySelector('tbody')).display})),bad:[...document.querySelectorAll('main button,main input,main select,main .card')].filter(e=>e.getClientRects().length&&((e.getBoundingClientRect().right>innerWidth+1)||(e.getBoundingClientRect().left<-1))).map(e=>[e.tagName,e.className,e.textContent?.slice(0,40)])})""")
                runs+=1
                if info['doc']>w+1 or any(t['scroll']>t['client']+2 for t in info['tables']) or info['bad']:
                    fails.append((size,theme,w,path,info));print('FAIL',fails[-1],flush=True)
                if size=='auto' and w in [390,1440] and path in ['','orders','settings','support','payouts','restaurants']:
                    screenshot(page, screenshot_dir, f'admin-{w}-{path or "dashboard"}.png')
                if size=='extra' and w==320 and path in ['','orders','settings']:
                    screenshot(page, screenshot_dir, f'admin-extra-{path or "dashboard"}.png')
            print(f'{theme}/{size} {w}px: 8 screens',flush=True)
        print('JS/console errors',errors[:10],flush=True)
        if errors:fails.append((size,'errors',errors))
        c.close()

    print("LAYOUT RUNS", runs, "FAILS", len(fails), flush=True)
    if report_path:
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps({"runs":runs,"fails":fails},indent=2))
    assert not fails, fails[:3]

def assert_no_scroll(pg):
    assert pg.evaluate('document.documentElement.scrollWidth<=innerWidth+1')
    for d in pg.locator('.dialog-card').all():
        assert d.evaluate('e=>e.scrollWidth<=e.clientWidth+2')
def state(pg):
    return pg.evaluate("JSON.parse(localStorage.getItem('swad_admin_v2')).state")
def go(pg, name):
    if pg.get_by_role('button',name='Open navigation').is_visible():
        pg.get_by_role('button',name='Open navigation').click()
        nav=pg.get_by_role('navigation',name='Mobile admin navigation')
        expect(nav).to_be_visible()
        assert_no_scroll(pg)
    else:
        nav=pg.get_by_role('navigation',name='Admin navigation',exact=True)
    nav.get_by_role('link',name=re.compile('^'+name+'(?:,|$)')).click()
    expect(pg.locator('main h1')).to_have_text(name)
    assert_no_scroll(pg)
def row(pg,text):return pg.locator('tbody tr').filter(has_text=text)
def tab(pg,text):pg.get_by_role('button',name=re.compile('^'+text+r'\b')).click()
def order_filter(pg,val,text):
    sel=pg.locator('.admin-filter-select select')
    if sel.is_visible():sel.select_option(val)
    else:tab(pg,text)

def run_actions(b, screenshot_dir):
    base = BASE
    for width,theme,size in [(390,'light','auto'),(768,'dark','comfortable'),(1440,'light','auto'),(320,'dark','extra')]:
        ctx=b.new_context(viewport={'width':width,'height':844 if width<768 else 1000},color_scheme=theme)
        ctx.add_init_script(f"if(!localStorage.getItem('swadconnect-display-size'))localStorage.setItem('swadconnect-display-size','{size}')")
        ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
        pg=ctx.new_page();errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.goto(base)
        expect(pg.get_by_role('heading',name='Dashboard',exact=True)).to_be_visible()
        expect(pg.locator('.admin-metric')).to_have_count(5)
        expect(pg.locator('.admin-bar-row')).to_have_count(8)
        if width==1440:
            pg.get_by_role('button',name='Collapse sidebar').click();expect(pg.locator('.admin-shell')).to_have_class(re.compile('sidebar-collapsed'));assert_no_scroll(pg)
            pg.get_by_role('button',name='Expand sidebar').click()
        else:
            pg.get_by_role('button',name='Open navigation').click()
            expect(pg.get_by_role('dialog',name='Admin navigation')).to_be_visible()
            assert_no_scroll(pg)
            if width==390:screenshot(pg, screenshot_dir, 'admin-390-navigation.png')
            pg.keyboard.press('Escape');expect(pg.get_by_role('dialog')).to_have_count(0)
            expect(pg.get_by_role('button',name='Open navigation')).to_be_focused()
        # dashboard quick link, order detail, filter search, assign and cancel
        pg.get_by_role('link',name=re.compile('Unassigned orders:')).click()
        expect(pg.locator('main h1')).to_have_text('Orders')
        order_filter(pg,'accepted','Accepted')
        pg.get_by_role('searchbox',name='Search orders').fill('3002')
        expect(pg.locator('tbody tr')).to_have_count(1)
        pg.get_by_role('button',name='View order #3002').click()
        expect(pg.get_by_role('dialog',name='Order #3002')).to_be_visible()
        assert_no_scroll(pg)
        expect(pg.locator('.admin-detail-grid')).to_contain_text('Kiran P.')
        if width==390: screenshot(pg, screenshot_dir, 'admin-390-order-detail.png')
        pg.get_by_role('button',name='Close',exact=True).click()
        pg.get_by_label('Assign rider to order #3002').select_option('1')
        expect(row(pg,'#3002')).to_contain_text('Ravi Kumar')
        pg.get_by_role('button',name='Cancel order #3002').click()
        assert_no_scroll(pg)
        pg.get_by_label('Reason').select_option('Customer request')
        pg.get_by_role('button',name='Cancel and refund').click()
        order_filter(pg,'cancelled','Cancelled')
        expect(row(pg,'#3002')).to_contain_text('Cancelled')
        assert next(x for x in state(pg)['orders'] if x['id']==3002)['st']=='cancelled'
        # restaurants approval, missing FSSAI, commission, suspend and reinstate
        go(pg,'Restaurants')
        expect(row(pg,'Wok Street').get_by_role('button',name='Approve')).to_be_disabled()
        pg.get_by_role('searchbox',name='Search restaurants').fill('Spice Route')
        expect(pg.locator('tbody tr')).to_have_count(1)
        pg.get_by_label('Commission percent for Spice Route').fill('27');pg.get_by_label('Commission percent for Spice Route').press('Enter')
        assert next(x for x in state(pg)['rests'] if x['n']=='Spice Route')['comm']==27
        row(pg,'Spice Route').get_by_role('button',name='Approve').click()
        tab(pg,'Approved');expect(row(pg,'Spice Route')).to_be_visible()
        row(pg,'Spice Route').get_by_role('button',name='Suspend').click()
        tab(pg,'Suspended');row(pg,'Spice Route').get_by_role('button',name='Reinstate').click()
        tab(pg,'Approved');expect(row(pg,'Spice Route')).to_be_visible()
        pg.get_by_role('searchbox',name='Search restaurants').fill('')
        tab(pg,'Pending approval');row(pg,'Wok Street').get_by_role('button',name='Reject').click()
        tab(pg,'Suspended');expect(row(pg,'Wok Street')).to_be_visible()
        # riders verification, suspend/reinstate, cash
        go(pg,'Riders')
        row(pg,'Anil T.').get_by_role('button',name='Verify').click()
        tab(pg,'Active');expect(row(pg,'Anil T.')).to_be_visible()
        row(pg,'Suresh B.').get_by_role('button',name='Collect cash').click()
        assert next(x for x in state(pg)['riders'] if x['n']=='Suresh B.')['cash']==0
        row(pg,'Anil T.').get_by_role('button',name='Suspend').click()
        tab(pg,'Suspended');row(pg,'Anil T.').get_by_role('button',name='Reinstate').click()
        tab(pg,'Active');expect(row(pg,'Anil T.')).to_be_visible()
        tab(pg,'Documents to review');row(pg,'Divya S.').get_by_role('button',name='Reject').click()
        tab(pg,'Suspended');expect(row(pg,'Divya S.')).to_be_visible()
        # customers
        go(pg,'Customers');pg.get_by_role('searchbox',name='Search customers').fill('Ananya')
        pg.get_by_role('button',name='Block Ananya R.').click();tab(pg,'Blocked')
        expect(row(pg,'Ananya R.')).to_contain_text('Blocked');pg.get_by_role('button',name='Unblock Ananya R.').click();tab(pg,'Active')
        expect(row(pg,'Ananya R.')).to_contain_text('Active')
        # payouts
        go(pg,'Payouts')
        payrow=pg.locator('tbody tr').first
        payrow.get_by_role('button',name='Mark paid').click();expect(payrow).to_contain_text('Paid')
        assert state(pg)['paid']
        # support validation, reply, resolve
        go(pg,'Support');pg.get_by_role('searchbox',name='Search tickets').fill('payout')
        ticket=pg.locator('.admin-ticket').first;ticket.get_by_role('button',name='Reply').click()
        assert_no_scroll(pg)
        pg.get_by_role('button',name='Send reply').click();expect(pg.get_by_role('dialog',name='Reply to ticket')).to_be_visible();expect(pg.locator('#ticket-reply-error')).to_have_text('Write a reply')
        pg.get_by_label('Your reply').fill('QA test reply');pg.get_by_role('button',name='Send reply').click()
        expect(ticket).to_contain_text('QA test reply')
        ticket.get_by_role('button',name='Resolve').click();tab(pg,'Resolved')
        expect(pg.locator('.admin-ticket').first).to_contain_text('QA test reply')
        # settings values, zone, save, team validation, remove, audit
        go(pg,'Settings');pg.get_by_label('Default commission (%)').fill('22')
        zone=pg.get_by_role('button',name=re.compile('Benz Circle'))
        previous=zone.get_attribute('aria-pressed');zone.click();assert zone.get_attribute('aria-pressed')!=previous
        pg.get_by_role('button',name='Save settings').click()
        assert state(pg)['set']['comm']==22
        pg.get_by_role('button',name='Add admin').click();assert_no_scroll(pg);expect(pg.locator('.toast')).to_be_hidden()
        pg.get_by_role('dialog',name='Add admin').get_by_role('button',name='Add',exact=True).click()
        expect(pg.get_by_role('dialog',name='Add admin')).to_be_visible();expect(pg.locator('#admin-name-error')).to_have_text('Enter a name')
        pg.get_by_label('Name',exact=True).fill('QA Test Admin');pg.get_by_label('Role',exact=True).select_option('Finance')
        if width==320:screenshot(pg, screenshot_dir, 'admin-extra-add-admin.png')
        pg.get_by_role('dialog',name='Add admin').get_by_role('button',name='Add',exact=True).click()
        expect(row(pg,'QA Test Admin')).to_contain_text('Finance')
        row(pg,'QA Test Admin').get_by_role('button',name='Remove').click()
        expect(row(pg,'QA Test Admin')).to_have_count(0);expect(pg.locator('.admin-audit-list')).to_contain_text('Removed admin QA Test Admin')
        pg.reload();expect(pg.get_by_label('Default commission (%)')).to_have_value('22')
        # account display control and actual sign-out flow
        pg.get_by_role('button',name='Admin account').click();pg.get_by_role('button',name='Display size').click()
        assert_no_scroll(pg)
        pg.get_by_role('radio',name=re.compile('^Large ')).check();expect(pg.locator('html')).to_have_attribute('data-display-size','large')
        pg.get_by_role('button',name='Done').click();assert_no_scroll(pg)
        theme_button=pg.locator('.admin-theme-trigger')
        if theme_button.is_visible():theme_button.click()
        else:
            pg.get_by_role('button',name='Admin account').click()
            pg.locator('.admin-account-pop .admin-account-theme').click()
        expect(pg.locator('html')).to_have_attribute('data-theme','dark' if theme=='light' else 'light')
        pg.get_by_role('button',name='Admin account').click();pg.get_by_role('button',name='Sign out').click()
        expect(pg.get_by_role('heading',name='You are signed out')).to_be_visible();assert_no_scroll(pg)
        pg.get_by_role('button',name='Sign in as Admin').click()
        expect(pg.locator('main h1')).to_have_text('Settings')
        assert_no_scroll(pg)
        assert not errs,errs
        print('PASS',width,theme,size,'all 8 page workflows + navigation, modals, display, theme, sign-in/out and persistence',flush=True)
        ctx.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--mode", choices=["all","layout","actions"], default="all")
    parser.add_argument("--browser-executable", help="Optional path to installed Chromium")
    parser.add_argument("--screenshots", type=Path, help="Optional local screenshot directory")
    parser.add_argument("--report", type=Path, help="Optional JSON layout-test report")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        launch = {"headless": True}
        if args.browser_executable:
            launch["executable_path"] = args.browser_executable
        browser = playwright.chromium.launch(**launch)
        try:
            if args.mode in ("all","actions"):
                run_actions(browser,args.screenshots)
            if args.mode in ("all","layout"):
                run_layout(browser,args.screenshots,args.report)
        finally:
            browser.close()

if __name__ == "__main__":
    main()
