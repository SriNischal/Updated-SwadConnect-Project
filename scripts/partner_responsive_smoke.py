"""Responsive and functional Chromium QA for the local Partner demo.
Run npm run dev:partner first. Uses isolated browser storage and blocks external
requests. No real restaurant, customer or financial data is used.
"""
import argparse
import json
import re
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = "http://localhost:5182/"
ROUTES = {"": "Spice", "orders": "Orders", "menu": "Menu", "reviews": "Reviews", "insights": "Insights",
          "payouts": "Payouts", "offers": "Offers", "ads": "Ads", "staff": "Staff", "help": "Help", "profile": "Restaurant profile"}
WIDTHS = [320, 375, 390, 480, 481, 600, 767, 768, 900, 1024, 1025, 1088, 1280, 1440, 1600]
SEED = """(theme) => {
 const now=Date.now();
 const sample={cust:'Ananya R.',items:'2 × Chicken biryani',sub:500,at:now-60000,acc:now-120000,eta:15,note:'Less spicy please'};
 const orders=['placed','accepted','ready','picked','delivered','rejected','cancelled'].map((st,i)=>({...sample,id:1001+i,st,why:i===5?'Item out of stock':undefined,prep:i===4?12:undefined,at:now-i*86400000/2}));
 localStorage.setItem('swad_partner_v2',JSON.stringify({version:1,state:{
 theme,signedOut:false,approved:true,accepting:true,reopen:'',auto:false,commission:20,nid:1010,
 p:{name:'Spice',cuisines:'Biryani, South Indian',desc:'Biryani and starters',two:500,cover:'',logo:'',owner:'Restaurant Owner',phone:'',email:'',street:'Suryaraopeta',area:'Suryaraopeta',city:'Vijayawada',pin:'520002',opens:'09:00',closes:'22:00',eta:30,fee:29,min:99,banner:'',veg:false},
 sections:['Biryani','Starters','Desserts'],dishes:[
 {id:1,n:'Chicken biryani',price:250,prep:15,sec:'Biryani',veg:false,best:true,on:true,desc:'Aromatic rice',from:'11:00',to:'22:00',variants:'Half, 150',addons:'Raita, 20'},
 {id:2,n:'Paneer tikka',price:180,prep:20,sec:'Starters',veg:true,best:false,on:false,until:'for 1 hour'},
 {id:3,n:'Gulab jamun',price:70,prep:5,sec:'Desserts',veg:true,best:false,on:true},
 {id:4,n:'Masala dosa',price:150,prep:15,sec:'',veg:true,best:false,on:true}],
 orders,reviews:[{r:5,t:'Great flavour, generous portion.',cust:'Ananya R.',oid:1005},{r:3,t:'Good, but a little spicy.',cust:'Kiran P.',oid:1011,reply:'Thank you for your feedback.'}],
 offers:[{id:1,t:'Weekend special',pct:20,min:499,on:true},{id:2,t:'Lunch promotion',pct:10,min:199,on:false}],
 ads:[{id:1,t:'Chicken biryani',b:200,d:7,on:true}],
 staff:[{id:1,n:'Demo Manager',p:'',r:'Manager'},{id:2,n:'Demo Kitchen Team',p:'',r:'Kitchen'}],tickets:[{id:1,s:'Menu issue',m:'Demo support ticket',at:now}],leave:''}}));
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
      tables:[...document.querySelectorAll('.partner-table .responsive-table,.dialog-card')].filter(e=>e.clientWidth).map(e=>({client:e.clientWidth,scroll:e.scrollWidth})),
      bad:[...document.querySelectorAll('main button,main input,main select,main textarea,main .card,main .partner-order-card,main .partner-dish-card,main .partner-list-card,main .partner-chart-day,nav a,nav button,.partner-topbar button,.dialog-card button,.dialog-card input,.dialog-card textarea,.dialog-card select')].filter(e=>e.getClientRects().length&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left < -1)).map(e=>[e.tagName,e.className,e.textContent?.slice(0,40)])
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
                    screenshot(pg,images,f'partner-{size}-{w}-{path or "home"}.png')
                if not pop and w==390 and not path:
                    screenshot(pg,images,'partner-390-initial-home.png')
            print(f'{theme}/{size} {w}x{h or (844 if w<768 else 1000)} {"populated" if pop else "empty"}: 11 screens',flush=True)
        if errors:failures.append([size,theme,'errors',errors])
        ctx.close()
    print('LAYOUT RUNS',runs,'FAILURES',len(failures),flush=True)
    if report:
        report.parent.mkdir(parents=True,exist_ok=True)
        report.write_text(json.dumps({'runs':runs,'failures':failures},indent=2))
    assert not failures,failures[:4]

def state(pg):
    return pg.evaluate("JSON.parse(localStorage.getItem('swad_partner_v2')).state")

def order(pg,i):
    return next(o for o in state(pg)['orders'] if o['id']==i)

def card(pg,i):
    return pg.get_by_role('article',name=f'Order #{i}',exact=True)

def button(pg,name):
    return pg.get_by_role('button',name=name,exact=True)

def dialog(pg,name):
    d=pg.get_by_role('dialog',name=name,exact=True)
    expect(d).to_be_visible();no_scroll(pg)
    return d

def go(pg,name,restaurant='Spice'):
    quick=pg.get_by_role('navigation',name='Quick navigation')
    if quick.is_visible():
        if name in ('Overview','Orders','Menu'):
            quick.get_by_role('link',name=name,exact=True).click()
        else:
            quick.get_by_role('button',name='More').click()
            dialog(pg,'More')
            pg.get_by_role('navigation',name='More pages').get_by_role('link',name=name,exact=True).click()
    else:
        pg.get_by_role('navigation',name='Partner navigation').get_by_role('link',name=name,exact=True).click()
    expect(pg.locator('main h1')).to_have_text(restaurant if name=='Overview' else name)
    no_scroll(pg)

def status(pg,value,label):
    if pg.get_by_label('Order status',exact=True).is_visible():
        pg.get_by_label('Order status',exact=True).select_option(value)
    else:
        pg.locator('.partner-status-tabs').get_by_role('button',name=re.compile('^'+label+r'\b')).click()
    no_scroll(pg)

def run_actions(browser,images):
    for width,theme,size in [(390,'light','auto'),(768,'dark','comfortable'),(1440,'light','auto'),(320,'dark','extra')]:
        ctx,pg,errors=setup(browser,width,theme,size,deterministic=True)
        pg.goto(BASE)
        expect(pg.locator('main h1')).to_have_text('Spice')
        expect(button(pg,'Place test customer order')).to_be_disabled()
        if pg.get_by_role('button',name='Collapse sidebar').is_visible():
            button(pg,'Collapse sidebar').click();expect(pg.locator('.partner-shell')).to_have_class(re.compile('partner-sidebar-collapsed'))
            no_scroll(pg);button(pg,'Expand sidebar').click()
        else:
            more=button(pg,'More');more.click();dialog(pg,'More')
            if width==390:screenshot(pg,images,'partner-390-more.png')
            pg.keyboard.press('Escape');expect(pg.get_by_role('dialog')).to_have_count(0);expect(more).to_be_focused()
        # Approval, open/closed status, auto accept, complete manual order lifecycle.
        button(pg,'Approve kitchen').click()
        assert state(pg)['approved']
        button(pg,'Closed').click();expect(button(pg,'Place test customer order')).to_be_disabled()
        pg.get_by_label('Reopens',exact=True).select_option('In 1 hour')
        assert state(pg)['reopen']=='In 1 hour'
        button(pg,'Accepting orders').click()
        button(pg,'Place test customer order').click()
        assert order(pg,1001)['st']=='placed'
        go(pg,'Orders')
        card(pg,1001).get_by_role('button',name='Accept',exact=True).click()
        d=dialog(pg,'Accept order #1001')
        if width in (390,320):screenshot(pg,images,f'partner-{width}-accept.png')
        d.get_by_role('button',name='20 min',exact=True).click()
        assert order(pg,1001)['eta']==20 and order(pg,1001)['st']=='accepted'
        status(pg,'kitchen','In the kitchen')
        card(pg,1001).get_by_role('button',name='Mark ready').click()
        status(pg,'ready','Ready')
        card(pg,1001).get_by_role('button',name='Demo: rider picks up').click()
        status(pg,'way','On the way')
        card(pg,1001).get_by_role('button',name='Demo: delivered').click()
        status(pg,'done','Delivered')
        expect(card(pg,1001)).to_be_visible()
        assert order(pg,1001)['st']=='delivered' and state(pg)['reviews']
        button(pg,'Place test customer order').click()
        status(pg,'new','New')
        card(pg,1002).get_by_role('button',name='Reject').click()
        dialog(pg,'Reject order #1002').get_by_role('button',name='Item out of stock').click()
        assert order(pg,1002)['st']=='rejected'
        status(pg,'cancel','Cancelled')
        expect(card(pg,1002)).to_contain_text('Item out of stock')
        status(pg,'all','All')
        pg.get_by_label('Date',exact=True).select_option('today')
        pg.get_by_label('Customer',exact=True).select_option(order(pg,1001)['cust'])
        pg.get_by_role('searchbox',name='Search orders').fill('#1001')
        expect(pg.locator('.partner-order-card')).to_have_count(1)
        go(pg,'Overview')
        pg.get_by_role('switch',name='Auto-accept new orders').click()
        button(pg,'Place test customer order').click()
        assert order(pg,1003)['st']=='accepted' and order(pg,1003)['eta']==15
        # Menu: section, dish details, photo upload, sold out/restock, edit, CSV template/import, delete.
        go(pg,'Menu')
        button(pg,'Add section').click();expect(pg.get_by_text('Enter a section name',exact=True)).to_be_visible()
        pg.get_by_label('New section',exact=True).fill('Test starters')
        button(pg,'Add section').click();assert 'Test starters' in state(pg)['sections']
        button(pg,'Add dish').click()
        d=dialog(pg,'Add dish')
        d.get_by_role('button',name='Save dish').click();expect(d.get_by_text('Enter a dish name')).to_be_visible()
        d.get_by_label('Dish name').fill('Demo paneer')
        d.get_by_label('Description').fill('Demo dish description')
        d.get_by_label('Price (₹)').fill('185')
        d.get_by_label('Prep time (min)').fill('18')
        d.get_by_label('Available from').fill('11:00')
        d.get_by_label('Available until').fill('22:00')
        d.get_by_label('Sizes or variants (one per line: name, price)').fill('Half, 100\nFull, 185')
        d.get_by_label('Add-ons (one per line: name, price)').fill('Raita, 20')
        d.get_by_label('Section',exact=True).select_option('Test starters')
        d.get_by_label('Bestseller',exact=True).check()
        # a tiny, valid local PNG; no external image source.
        import base64
        pix=base64.b64decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jgdkAAAAASUVORK5CYII=')
        d.get_by_label('Photo').set_input_files({'name':'demo.png','mimeType':'image/png','buffer':pix})
        expect(d.get_by_alt_text('Dish preview')).to_be_visible()
        if width in (390,320):screenshot(pg,images,f'partner-{width}-dish.png')
        d.get_by_role('button',name='Save dish').click()
        dish=next(x for x in state(pg)['dishes'] if x['n']=='Demo paneer')
        assert dish['price']==185 and dish['prep']==18 and dish['img'].startswith('data:image/jpeg') and dish['best']
        pg.get_by_role('searchbox',name='Search dishes').fill('Demo paneer')
        expect(pg.get_by_role('article',name='Demo paneer',exact=True)).to_be_visible()
        pg.get_by_role('switch',name='In stock: Demo paneer').click()
        dialog(pg,'Mark sold out').get_by_role('button',name='1 hour',exact=True).click()
        assert not next(x for x in state(pg)['dishes'] if x['id']==dish['id'])['on']
        pg.get_by_label('Filter availability').select_option('out')
        expect(pg.get_by_role('article',name='Demo paneer',exact=True)).to_be_visible()
        pg.get_by_role('switch',name='In stock: Demo paneer').click()
        pg.get_by_label('Filter availability').select_option('all')
        button(pg,'Edit Demo paneer').click();d=dialog(pg,'Edit dish')
        d.get_by_label('Price (₹)').fill('195');d.get_by_role('button',name='Save dish').click()
        assert next(x for x in state(pg)['dishes'] if x['id']==dish['id'])['price']==195
        with pg.expect_download() as download:button(pg,'CSV template').click()
        assert download.value.suggested_filename=='swadconnect-menu-template.csv'
        file=pg.locator('input[aria-label="Import menu CSV"]')
        file.set_input_files({'name':'empty.csv','mimeType':'text/csv','buffer':b'name,price,prep,section,veg\n'})
        d=dialog(pg,'Review menu import');expect(d.get_by_text(re.compile('No dishes found'))).to_be_visible()
        expect(d.get_by_role('button',name='Import 0 dishes')).to_be_disabled()
        d.get_by_role('button',name='Cancel').click()
        csv=b'name,price,prep,section,veg\nTest dosa,100,10,Breakfast,yes\nTest rice,130,15,Lunch,no\n'
        file.set_input_files({'name':'demo.csv','mimeType':'text/csv','buffer':csv})
        d=dialog(pg,'Review menu import');expect(d.get_by_text('Test dosa',exact=True)).to_be_visible()
        if width==390:screenshot(pg,images,'partner-390-import.png')
        d.get_by_role('button',name='Import 2 dishes').click()
        assert 'Breakfast' in state(pg)['sections'] and any(x['n']=='Test dosa' for x in state(pg)['dishes'])
        button(pg,'Delete Test dosa').click();dialog(pg,'Delete dish?').get_by_role('button',name='Delete dish').click()
        assert not any(x['n']=='Test dosa' for x in state(pg)['dishes'])
        sec=pg.locator('.partner-menu-section').filter(has=pg.get_by_role('heading',name='Test starters',exact=True))
        sec.get_by_role('button',name='Remove section').click()
        dialog(pg,'Remove section?').get_by_role('button',name='Remove section').click()
        assert next(x for x in state(pg)['dishes'] if x['id']==dish['id'])['sec']==''
        # Review reply, reporting, marketing, staff, help and profile.
        go(pg,'Reviews')
        button(pg,'Reply').click();d=dialog(pg,'Reply to review')
        d.get_by_role('button',name='Post reply').click();expect(d.get_by_text('Write a reply')).to_be_visible()
        d.get_by_label('Reply',exact=True).fill('Thank you for your feedback.')
        d.get_by_role('button',name='Post reply').click()
        assert state(pg)['reviews'][0]['reply']=='Thank you for your feedback.'
        pg.get_by_label('Filter reviews').select_option('unreplied')
        expect(pg.get_by_text('No matching reviews.')).to_be_visible()
        go(pg,'Insights');expect(pg.locator('.partner-chart-day')).to_have_count(7)
        go(pg,'Payouts');expect(pg.locator('tbody tr')).to_have_count(1)
        expect(pg.locator('tbody tr')).to_contain_text('#1001')
        go(pg,'Offers')
        button(pg,'Create offer').click();d=dialog(pg,'Create offer')
        d.get_by_role('button',name='Create offer').click();expect(d.get_by_text('Name the offer')).to_be_visible()
        d.get_by_label('Offer name').fill('Demo discount')
        d.get_by_label('Discount (%)').fill('25')
        d.get_by_label('Minimum order (₹)').fill('300')
        d.get_by_role('button',name='Create offer').click()
        assert state(pg)['offers'][0]['pct']==25
        pg.get_by_role('switch',name='Offer live: Demo discount').click();assert not state(pg)['offers'][0]['on']
        button(pg,'Delete offer Demo discount').click();dialog(pg,'Delete offer?').get_by_role('button',name='Delete offer').click()
        assert not state(pg)['offers']
        go(pg,'Ads');button(pg,'Start campaign').click();d=dialog(pg,'Start ad campaign')
        d.get_by_label('Dish to promote').select_option('Demo paneer')
        d.get_by_label('Budget per day (₹)').fill('150')
        d.get_by_label('Run for (days)').fill('5')
        d.get_by_role('button',name='Start campaign').click()
        assert state(pg)['ads'][0]['b']==150 and state(pg)['ads'][0]['d']==5
        pg.get_by_role('switch',name='Campaign running: Demo paneer').click();assert not state(pg)['ads'][0]['on']
        button(pg,'Delete campaign Demo paneer').click();dialog(pg,'Delete campaign?').get_by_role('button',name='Delete campaign').click()
        assert not state(pg)['ads']
        go(pg,'Staff');button(pg,'Add staff').click();d=dialog(pg,'Add staff member')
        d.get_by_role('button',name='Add staff').click();expect(d.get_by_text('Enter a name')).to_be_visible()
        d.get_by_label('Name',exact=True).fill('Demo Staff')
        d.get_by_label('Role',exact=True).select_option('Kitchen')
        d.get_by_role('button',name='Add staff').click()
        assert state(pg)['staff'][0]['r']=='Kitchen'
        button(pg,'Remove Demo Staff').click();dialog(pg,'Remove staff member?').get_by_role('button',name='Remove staff').click()
        assert not state(pg)['staff']
        go(pg,'Help')
        pg.get_by_role('searchbox',name='Search help').fill('import')
        pg.get_by_text('Can I import my whole menu?',exact=True).click()
        expect(pg.get_by_text(re.compile('Yes. Tap Import from file'))).to_be_visible()
        button(pg,'Contact support').click();d=dialog(pg,'Contact support')
        d.get_by_role('button',name='Send').click();expect(d.get_by_text('Describe the problem')).to_be_visible()
        d.get_by_label('Topic').select_option('Menu issue');d.get_by_label('Message').fill('Demo menu support request')
        d.get_by_role('button',name='Send').click();assert state(pg)['tickets'][0]['s']=='Menu issue'
        go(pg,'Restaurant profile')
        pg.get_by_label('Restaurant name',exact=True).fill('');button(pg,'Save profile').click()
        expect(pg.get_by_text('Restaurant name is required')).to_be_visible()
        pg.get_by_label('Restaurant name',exact=True).fill('Spice Demo')
        pg.get_by_label('Cuisines',exact=True).fill('South Indian')
        pg.get_by_label('Opens at',exact=True).fill('09:00')
        pg.get_by_label('Closes at',exact=True).fill('22:00')
        pg.get_by_role('switch',name='Pure vegetarian kitchen').click()
        pg.get_by_label('Day off',exact=True).fill('2027-01-02')
        button(pg,'Save day off').click();assert state(pg)['leave']=='2027-01-02'
        button(pg,'Save profile').click()
        assert state(pg)['p']['name']=='Spice Demo' and state(pg)['p']['veg']
        pg.reload();expect(pg.get_by_label('Restaurant name',exact=True)).to_have_value('Spice Demo')
        # Account preferences, sign-out and persisted data.
        button(pg,'Restaurant account').click();d=dialog(pg,'Restaurant account')
        d.get_by_role('button',name='Display size').click()
        d=dialog(pg,'Display size')
        d.get_by_role('radio',name=re.compile('^Extra large')).check()
        expect(pg.locator('html')).to_have_attribute('data-display-size','extra')
        no_scroll(pg);d.get_by_role('button',name='Done').click()
        button(pg,'Restaurant account').click()
        dialog(pg,'Restaurant account').get_by_role('button',name=f'Switch to {"dark" if theme=="light" else "light"} theme').click()
        assert state(pg)['theme']!=theme
        button(pg,'Restaurant account').click()
        dialog(pg,'Restaurant account').get_by_role('button',name='Sign out').click()
        expect(pg.get_by_role('heading',name='You are signed out')).to_be_visible()
        assert state(pg)['signedOut']
        button(pg,'Sign in as Spice Demo').click()
        expect(pg.locator('main h1')).to_have_text('Restaurant profile')
        pg.reload();assert order(pg,1001)['st']=='delivered' and state(pg)['p']['name']=='Spice Demo'
        no_scroll(pg);assert not errors,errors
        print('PASS',width,theme,size,'all 11 workflows, validation, navigation, CSV, state and settings',flush=True)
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
