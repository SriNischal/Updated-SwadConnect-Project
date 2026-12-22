"""Responsive and functional Chromium QA for the local Rider demo.
Run npm run dev:rider first. Uses isolated browser storage and blocks external
requests, including maps, which are checked by link destination only.
"""
import argparse
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:5183/"
ROUTES = {"": "Hi, Ravi", "deliveries": "Deliveries", "earnings": "Earnings",
          "incentives": "Incentives", "profile": "Profile", "help": "Help"}
WIDTHS = [320, 375, 390, 480, 481, 600, 767, 768, 900, 1024, 1025, 1088, 1280, 1440, 1600]
SEED = """(theme) => {
 const now=Date.now();
 const sample={rest:'Bezawada Biryani House',ra:'Benz Circle',cust:'Ananya R.',
 ca:'Governorpet',pk:2.1,dr:3.1,pay:{b:30,d:22,p:20,tip:10,t:82},
 cod:true,amt:350,otp:'2468',at:now-60000};
 localStorage.setItem('swad_rider_v2',JSON.stringify({version:1,state:{
 theme,signedOut:false,online:true,since:now-120000,mins:35,shift:'full',
 nid:5010,orders:['atCust','req','done','rejected'].map((st,i)=>({...sample,st,id:5001+i})),
 cash:350,rej:1,p:{name:'Ravi Kumar',phone:'',vehicle:'Bike',plate:'',city:'Vijayawada',bank:'',ifsc:'',emg:'',emgp:''},
 docs:{aadhaar:2,licence:2,rc:2,bank:2,photo:2},
 tickets:[{id:1,s:'Order issue',m:'Demo test message for support'}]}}));
}"""

def screenshot(pg, directory, name):
    if directory:
        directory.mkdir(parents=True, exist_ok=True)
        pg.screenshot(path=str(directory / name), animations="disabled")

def setup(browser, width, theme, size, populated=False, height=None, deterministic=False):
    ctx = browser.new_context(viewport={'width':width,'height':height or (844 if width < 768 else 1000)},color_scheme=theme)
    ctx.add_init_script(f"if(!localStorage.getItem('swadconnect-display-size'))localStorage.setItem('swadconnect-display-size','{size}')")
    if populated:
        ctx.add_init_script(f"({SEED})('{theme}')")
    if deterministic:
        ctx.add_init_script("Math.random=()=>0.1")
    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(BASE) else r.abort())
    pg=ctx.new_page()
    errors=[]
    pg.on('pageerror',lambda e:errors.append(str(e)))
    pg.on('console',lambda m:errors.append(m.text) if m.type=='error' and 'net::ERR_FAILED' not in m.text and 'net::ERR_BLOCKED_BY_CLIENT' not in m.text else None)
    return ctx, pg, errors

def layout_info(pg):
    return pg.evaluate("""()=>({
      width:innerWidth, doc:document.documentElement.scrollWidth,
      tables:[...document.querySelectorAll('.rider-table .responsive-table,.dialog-card')].filter(e=>e.clientWidth).map(e=>({client:e.clientWidth,scroll:e.scrollWidth})),
      bad:[...document.querySelectorAll('main button,main input,main select,main textarea,main .card,main .rider-delivery-card,nav a,nav button,.rider-topbar button,.dialog-card button,.dialog-card input,.dialog-card textarea,.dialog-card select')].filter(e=>e.getClientRects().length&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left < -1)).map(e=>[e.tagName,e.className,e.textContent?.slice(0,40)])
    })""")

def failed(info):
    return info['doc']>info['width']+1 or any(t['scroll']>t['client']+2 for t in info['tables']) or bool(info['bad'])

def no_scroll(pg):
    info=layout_info(pg)
    assert not failed(info),info

def run_layout(browser, images, report):
    failures=[];runs=0
    cases=[('auto','light',[(w,None) for w in WIDTHS],True),
           ('extra','dark',[(w,None) for w in WIDTHS],True),
           ('comfortable','light',[(320,None),(768,None),(1440,None)],True),
           ('large','dark',[(320,None),(768,None),(1440,None)],True),
           ('auto','light',[(320,None),(390,None),(768,None),(1440,None)],False),
           ('extra','dark',[(320,568),(667,375),(1366,600)],True)]
    for size,theme,viewports,pop in cases:
        ctx,pg,errors=setup(browser,390,theme,size,pop)
        for w,h in viewports:
            pg.set_viewport_size({'width':w,'height':h or (844 if w<768 else 1000)})
            for path,title in ROUTES.items():
                pg.goto(BASE+path,wait_until='domcontentloaded')
                expect(pg.locator('main h1')).to_have_text(title)
                info=layout_info(pg);runs+=1
                if failed(info):
                    failures.append([size,theme,w,h,path,pop,info]);print('FAIL',failures[-1],flush=True)
                if h is None and pop and ((size=='auto' and w in [390,1440]) or (size=='extra' and w==320)):
                    screenshot(pg,images,f'rider-{size}-{w}-{path or "home"}.png')
                if not pop and w==390 and not path:
                    screenshot(pg,images,'rider-390-initial-home.png')
            print(f'{theme}/{size} {w}x{h or (844 if w<768 else 1000)} {"populated" if pop else "empty"}: 6 screens',flush=True)
        if errors:failures.append([size,theme,'errors',errors])
        ctx.close()
    print('LAYOUT RUNS',runs,'FAILURES',len(failures),flush=True)
    if report:
        report.parent.mkdir(parents=True,exist_ok=True)
        report.write_text(json.dumps({'runs':runs,'failures':failures},indent=2))
    assert not failures,failures[:4]

def state(pg):
    return pg.evaluate("JSON.parse(localStorage.getItem('swad_rider_v2')).state")

def order(pg,i):
    return next(o for o in state(pg)['orders'] if o['id']==i)

def card(pg,i):
    return pg.get_by_role('article',name=f'Order #{i}',exact=True)

def go(pg,name):
    quick=pg.get_by_role('navigation',name='Quick navigation')
    if quick.is_visible():
        if name in ('Home','Deliveries','Earnings'):
            quick.get_by_role('link',name=name,exact=True).click()
        else:
            quick.get_by_role('button',name='More').click()
            expect(pg.get_by_role('dialog',name='More')).to_be_visible()
            no_scroll(pg)
            pg.get_by_role('navigation',name='More pages').get_by_role('link',name=name).click()
    else:
        pg.get_by_role('navigation',name='Rider navigation').get_by_role('link',name=name,exact=True).click()
    expect(pg.locator('main h1')).to_have_text('Hi, Ravi' if name=='Home' else name)
    no_scroll(pg)

def run_actions(browser,images):
    for width,theme,size in [(390,'light','auto'),(768,'dark','comfortable'),(1440,'light','auto'),(320,'dark','extra')]:
        ctx,pg,errors=setup(browser,width,theme,size,deterministic=True)
        pg.goto(BASE)
        expect(pg.locator('main h1')).to_have_text('Hi, Ravi')
        expect(pg.get_by_role('button',name='Create test request')).to_be_disabled()
        pg.get_by_role('button',name='Go online').click()
        expect(pg.get_by_text('Verify your documents first',exact=True)).to_be_visible()
        if width==1440:
            pg.get_by_role('button',name='Collapse sidebar').click()
            expect(pg.locator('.rider-shell')).to_have_class(re.compile('rider-sidebar-collapsed'))
            no_scroll(pg)
            pg.get_by_role('button',name='Expand sidebar').click()
        else:
            more=pg.get_by_role('button',name='More')
            more.click();expect(pg.get_by_role('dialog',name='More')).to_be_visible()
            no_scroll(pg)
            if width==390:screenshot(pg,images,'rider-390-more.png')
            pg.keyboard.press('Escape');expect(pg.get_by_role('dialog')).to_have_count(0);expect(more).to_be_focused()
        pg.get_by_role('link',name='Open profile').click()
        expect(pg.locator('main h1')).to_have_text('Profile')
        pg.get_by_role('button',name='Upload Aadhaar card').click()
        assert state(pg)['docs']['aadhaar']==1
        pg.get_by_role('button',name='Demo: verify all').click()
        assert all(v==2 for v in state(pg)['docs'].values())
        pg.get_by_label('Full name').fill('')
        pg.get_by_role('button',name='Save profile').click()
        expect(pg.get_by_text('Name is required',exact=True)).to_be_visible()
        pg.get_by_label('Full name').fill('Ravi Test')
        pg.get_by_label('Vehicle number').fill('DEMO-01')
        pg.get_by_role('button',name='Save profile').click()
        pg.reload()
        expect(pg.get_by_label('Full name')).to_have_value('Ravi Test')
        expect(pg.get_by_label('Vehicle number')).to_have_value('DEMO-01')
        go(pg,'Home')
        pg.get_by_role('button',name='Part-time').click()
        expect(pg.get_by_role('button',name='Part-time')).to_have_attribute('aria-pressed','true')
        pg.get_by_role('button',name='Go online').click()
        assert state(pg)['online'] and state(pg)['shift']=='part'
        request=pg.get_by_role('button',name='Create test request')
        for _ in range(4):request.click()
        assert len(state(pg)['orders'])==3
        assert order(pg,5001)['cod']
        card(pg,5001).get_by_role('button',name='Accept').click()
        assert order(pg,5001)['st']=='toRest'
        expect(card(pg,5002).get_by_role('button',name='Accept')).to_be_disabled()
        pg.get_by_role('button',name='Go offline').click()
        assert state(pg)['online']
        assert 'google.com/maps/dir/' in card(pg,5001).get_by_role('link',name='Navigate to restaurant').get_attribute('href')
        card(pg,5001).get_by_role('button',name='Reached restaurant').click()
        assert order(pg,5001)['st']=='atRest'
        card(pg,5001).get_by_role('button',name='Picked up order').click()
        assert order(pg,5001)['st']=='picked'
        go(pg,'Deliveries')
        assert 'google.com/maps/dir/' in card(pg,5001).get_by_role('link',name='Navigate to customer').get_attribute('href')
        card(pg,5001).get_by_role('button',name='Reached customer').click()
        assert order(pg,5001)['st']=='atCust'
        handover=card(pg,5001).get_by_label('Customer code')
        confirm=card(pg,5001).get_by_role('button',name='Confirm delivery')
        handover.fill('12');confirm.click()
        expect(pg.get_by_text('Enter the four-digit customer code.')).to_be_visible()
        handover.fill('0000');confirm.click()
        expect(pg.get_by_text('Code does not match. Ask the customer again.')).to_be_visible()
        assert order(pg,5001)['st']=='atCust'
        if width in (390,320): screenshot(pg,images,f'rider-{width}-wrong-code.png')
        handover.fill(order(pg,5001)['otp']);confirm.click()
        assert order(pg,5001)['st']=='done' and state(pg)['cash']==order(pg,5001)['amt']
        expect(pg.locator('.history-item')).to_have_count(1)
        go(pg,'Home')
        card(pg,5002).get_by_role('button',name='Reject').click()
        card(pg,5003).get_by_role('button',name='Reject').click()
        assert state(pg)['rej']==2
        pg.get_by_role('button',name='Go offline').click()
        assert not state(pg)['online']
        expect(request).to_be_disabled()
        go(pg,'Deliveries')
        pg.get_by_role('button',name=re.compile('^Delivered')).click()
        expect(pg.locator('.history-item')).to_have_count(1)
        pg.get_by_role('button',name=re.compile('^Rejected')).click()
        expect(pg.locator('.history-item')).to_have_count(2)
        pg.get_by_role('searchbox',name='Search deliveries').fill('#5002')
        expect(pg.locator('.history-item')).to_have_count(1)
        go(pg,'Earnings')
        expect(pg.locator('tbody tr')).to_have_count(1)
        expect(pg.locator('tbody tr')).to_contain_text('#5001')
        pg.get_by_role('button',name='Deposit cash').click()
        assert state(pg)['cash']==0
        expect(pg.get_by_role('button',name='Deposit cash')).to_be_disabled()
        go(pg,'Incentives')
        expect(pg.get_by_text('At risk',exact=True)).to_be_visible()
        go(pg,'Help')
        pg.get_by_role('searchbox',name='Search help').fill('customer code')
        pg.get_by_text('What is the customer code?',exact=True).click()
        expect(pg.get_by_text('A 4 digit code',exact=False)).to_be_visible()
        assert pg.get_by_role('link',name='Call 112').get_attribute('href')=='tel:112'
        pg.get_by_role('button',name='Contact support').click()
        expect(pg.get_by_role('dialog',name='Contact support')).to_be_visible()
        no_scroll(pg)
        pg.get_by_role('button',name='Send',exact=True).click()
        expect(pg.get_by_text('Describe the problem',exact=True)).to_be_visible()
        pg.get_by_label('Topic').select_option('Payment issue')
        pg.get_by_label('Message').fill('Sample payment issue: order 5001')
        if width in (390,320):screenshot(pg,images,f'rider-{width}-support-dialog.png')
        pg.get_by_role('button',name='Send',exact=True).click()
        assert state(pg)['tickets'][0]['s']=='Payment issue'
        expect(pg.get_by_text('Sample payment issue: order 5001')).to_be_visible()
        pg.get_by_role('button',name='Rider account').click()
        pg.get_by_role('dialog',name='Rider account').get_by_role('button',name='Display size').click()
        dialog=pg.get_by_role('dialog',name='Display size')
        expect(dialog).to_be_visible();no_scroll(pg)
        dialog.get_by_role('radio',name=re.compile('^Extra large')).check()
        expect(pg.locator('html')).to_have_attribute('data-display-size','extra')
        no_scroll(pg)
        dialog.get_by_role('button',name='Done').click()
        if width==390:screenshot(pg,images,'rider-390-large-help.png')
        pg.get_by_role('button',name='Rider account').click()
        dialog=pg.get_by_role('dialog',name='Rider account')
        dialog.get_by_role('button',name=f'Switch to {"dark" if theme=="light" else "light"} theme').click()
        assert state(pg)['theme']!=theme
        pg.get_by_role('button',name='Rider account').click()
        pg.get_by_role('button',name='Sign out',exact=True).click()
        expect(pg.get_by_role('heading',name='You are signed out')).to_be_visible()
        assert state(pg)['signedOut']
        pg.get_by_role('button',name='Sign in as Ravi Test').click()
        expect(pg.locator('main h1')).to_have_text('Help')
        pg.reload()
        expect(pg.get_by_text('Sample payment issue: order 5001')).to_be_visible()
        assert state(pg)['orders'][0]['st']=='done' and state(pg)['cash']==0
        no_scroll(pg)
        assert not errors,errors
        print('PASS',width,theme,size,'all six workflows, navigation, delivery/COD, validation, modals, display and persistence',flush=True)
        ctx.close()

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--mode',choices=['all','layout','actions'],default='all')
    parser.add_argument('--browser-executable')
    parser.add_argument('--screenshots',type=Path)
    parser.add_argument('--report',type=Path)
    args=parser.parse_args()
    with sync_playwright() as p:
        launch={'headless':True}
        if args.browser_executable:launch['executable_path']=args.browser_executable
        browser=p.chromium.launch(**launch)
        try:
            if args.mode in ('all','actions'):run_actions(browser,args.screenshots)
            if args.mode in ('all','layout'):run_layout(browser,args.screenshots,args.report)
        finally:browser.close()
if __name__=='__main__':main()
