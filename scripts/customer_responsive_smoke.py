"""Local customer UI regression suite. Isolated sample data, no external requests.
Start npm run dev:customer, then run with Python Playwright + Chromium.
"""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE='http://localhost:5184/'
ROUTES=['','r/biryani-house','search?q=biryani','checkout','orders','orders/7001','account','help']
WIDTHS=[320,375,390,480,481,600,767,768,900,1024,1025,1088,1280,1440,1600]
SEED="""(theme)=>{
 const key='swad_customer_v1', now=Date.now();
 const location={city:'Delhi NCR',area:'Hauz Khas',state:'Delhi',coordinates:{lat:28.5494,lng:77.2001},coordinateSource:'directory'};
 // Known locality coordinates are resolved by the app even if omitted.
 delete location.coordinates; delete location.coordinateSource;
 const line={key:'biryani-house-cdb|Full|Extra raita',dishId:'biryani-house-cdb',name:'Chicken Dum Biryani',diet:'nonveg',qty:2,unit:500,options:['Full','Extra raita']};
 const bill={items:1000,delivery:35,deliveryWaived:true,platform:6,packaging:20,gst:50,discount:60,tip:20,donation:3,total:1039};
 const order={restaurantId:'biryani-house',restaurantName:'Biryani House',lines:[line],bill,payment:'upi-gpay',address:'Home: Flat 302, Hauz Khas, Delhi NCR',instructions:['Leave at the door'],note:'Less spicy',handoverCode:'1234',rider:{name:'Demo rider',vehicle:'Bike',rating:4.8}};
 const orders=[{...order,id:7001,placedAt:now-32000},{...order,id:7002,placedAt:now-100000},{...order,id:7003,placedAt:now-1000,scheduledFor:'Tomorrow, 1:00 PM'},{...order,id:7004,placedAt:now-90000,cancelled:true}];
 localStorage.setItem(key,JSON.stringify({version:2,state:{theme,lang:'en',signedOut:false,name:'Demo Customer',phone:'',city:'Delhi NCR',deliveryLocation:location,addresses:[{...location,id:'a1',label:'Home',line:'Flat 302, Green Park Residency'}],addressId:'a1',vegMode:false,favourites:['biryani-house','udupi-swad'],favouriteDishes:['biryani-house:biryani-house-cdb'],cart:{restaurantId:'biryani-house',lines:[line]},coupon:'FEAST60',tip:20,donate:true,orders,nextOrderId:7005,wallet:250,member:false,recentSearches:['biryani'],notifications:[{id:1,title:'Order update',body:'Your order is being prepared',at:now,read:false}]}}));
}"""
def setup(browser,w,theme,size,pop=False,h=None):
    ctx=browser.new_context(viewport={'width':w,'height':h or (844 if w<768 else 1000)},color_scheme=theme,permissions=['clipboard-read','clipboard-write'])
    ctx.add_init_script(f"if(!localStorage.getItem('swadconnect-display-size'))localStorage.setItem('swadconnect-display-size','{size}')")
    if pop: ctx.add_init_script(f"({SEED})('{theme}')")
    ctx.route('**/*',lambda r:r.continue_() if r.request.url.startswith(BASE) else r.abort())
    page=ctx.new_page(); errs=[]
    page.on('pageerror',lambda e:errs.append(str(e)))
    page.on('console',lambda m:errs.append(m.text) if m.type=='error' and 'net::ERR_' not in m.text else None)
    return ctx,page,errs

def layout(page):
    return page.evaluate("""()=>({width:innerWidth,doc:document.documentElement.scrollWidth,dialogs:[...document.querySelectorAll('.dialog-card')].map(e=>[e.clientWidth,e.scrollWidth]),bad:[...document.querySelectorAll('main button,main input,main select,main textarea,main .card,main .rcard,main .mini,main .dish,main .checkout-line,nav a,header button,header input,header a,header .global-discovery-search,.dialog-card button,.dialog-card input,.dialog-card select,.dialog-card textarea')].filter(e=>e.getClientRects().length&&(e.getBoundingClientRect().right>innerWidth+1||e.getBoundingClientRect().left < -1)).map(e=>[e.tagName,e.className,e.textContent?.slice(0,35)])})""")

def failed(info): return info['doc']>info['width']+1 or bool(info['bad']) or any(b>a+2 for a,b in info['dialogs'])
def no_overflow(page):
    info=layout(page)
    assert not failed(info),info
def state(page): return page.evaluate("JSON.parse(localStorage.getItem('swad_customer_v1')).state")
def screenshot(page,folder,name):
    if folder:
        folder.mkdir(parents=True,exist_ok=True)
        page.screenshot(path=str(folder/name),animations='disabled')

def run_layout(browser,folder,report):
    failures=[]; runs=0
    cases=[('auto','light',[(w,None) for w in WIDTHS],True),('extra','dark',[(w,None) for w in WIDTHS],True),
           ('comfortable','light',[(320,None),(768,None),(1440,None)],True),('large','dark',[(320,None),(768,None),(1440,None)],True),
           ('auto','light',[(320,None),(390,None),(768,None),(1440,None)],False),('extra','dark',[(320,568),(667,375),(1366,600)],True)]
    for size,theme,windows,pop in cases:
        ctx,page,errors=setup(browser,390,theme,size,pop)
        for w,h in windows:
            page.set_viewport_size({'width':w,'height':h or (844 if w<768 else 1000)})
            for route in ROUTES:
                page.goto(BASE+route,wait_until='domcontentloaded')
                expect(page.locator('main')).to_be_visible()
                expect(page.locator('main')).not_to_be_empty()
                expect(page.get_by_role('search',name='Food and restaurant search')).to_have_count(1 if route=='' or route.startswith('search') else 0)
                expect(page.locator('nav a[href="/search"]:visible')).to_have_count(0)
                if route=='checkout':
                    expect(page.locator('.co' if pop else '.empty')).to_be_visible()
                if route=='orders/7001':
                    expect(page.locator('.track' if pop else '.empty')).to_be_visible()
                info=layout(page); runs+=1
                if failed(info):
                    failures.append([size,theme,w,h,route,pop,info]);print('FAIL',failures[-1],flush=True)
                if pop and not h and ((size=='auto' and w in (390,1440)) or (size=='extra' and w==320)):
                    screenshot(page,folder,f'customer-{size}-{w}-{route.replace("/","-").replace("?q=","-") or "home"}.png')
            print(f'{size}/{theme} {w}x{h or (844 if w<768 else 1000)} {"populated" if pop else "empty"}: 8 screens',flush=True)
        if errors: failures.append([size,theme,'errors',errors])
        ctx.close()
    print('LAYOUT RUNS',runs,'FAILURES',len(failures),flush=True)
    if report: report.write_text(json.dumps({'runs':runs,'failures':failures},indent=2))
    assert not failures,failures[:3]

def button(page,name): return page.get_by_role('button',name=name,exact=True)
def dialog(page,name): d=page.get_by_role('dialog',name=name,exact=True);expect(d).to_be_visible();no_overflow(page);return d

def run_functional(browser,folder):
    for w,theme,size in [(390,'light','auto'),(768,'dark','comfortable'),(1440,'light','auto'),(320,'dark','extra')]:
        ctx,page,errors=setup(browser,w,theme,size)
        page.goto(BASE,wait_until='domcontentloaded')
        cards=page.locator('#kitchens .rcard')
        expect(cards.first).to_be_visible()
        distances=cards.evaluate_all('(es)=>es.map(e=>Number(e.dataset.distanceKm))')
        assert distances==sorted(distances)
        # Redesigned discovery controls, offer carousel, responsive lists and filters.
        expect(page.locator('.featured-offer h2')).to_have_text('50% off your first order')
        button(page,'Next offer').click()
        expect(page.locator('.featured-offer h2')).to_have_text('Free delivery all week')
        button(page,'Previous offer').click()
        expect(page.locator('.featured-offer h2')).to_have_text('50% off your first order')
        if w<=900:
            button(page,'View all 6 restaurants').click()
            expect(page.locator('#kitchens .rcard:visible')).to_have_count(6)
            button(page,'Show fewer restaurants').click()
            expect(page.locator('#kitchens .rcard:visible')).to_have_count(4)
        button(page,'Biryani').click()
        expect(cards).to_have_count(1)
        button(page,'Show everything').click()
        expect(cards).to_have_count(6)
        page.get_by_role('button',name='Filters',exact=True).click()
        d=dialog(page,'Filter restaurants')
        d.get_by_label('Pure veg').check()
        d.get_by_role('button',name='Show 2 restaurants').click()
        expect(cards).to_have_count(2)
        button(page,'Reset filters').click()
        page.get_by_label('Sort kitchens').select_option('rating')
        assert cards.first.locator('h3').inner_text()=='Udupi Swad'
        page.get_by_label('Sort kitchens').select_option('distance')
        button(page,'Veg mode').click()
        assert state(page)['vegMode']
        expect(page.locator('.food-collection .vm.nonveg')).to_have_count(0)
        button(page,'Veg mode').click()
        assert not state(page)['vegMode']
        page.get_by_label('Search dishes or restaurants').fill('biryani')
        page.get_by_label('Search dishes or restaurants').press('Enter')
        expect(page).to_have_url(BASE+'search?q=biryani')
        expect(page.get_by_role('search',name='Food and restaurant search')).to_have_count(1)
        expect(page.get_by_label('Search dishes or restaurants')).to_have_value('biryani')
        page.get_by_label('Search dishes or restaurants').fill('Biryani House')
        page.get_by_label('Search dishes or restaurants').press('Enter')
        expect(page.locator('.rcard h3')).to_have_text('Biryani House')
        page.get_by_role('button',name='Clear search',exact=True).click()
        expect(page.get_by_text('Recent searches')).to_be_visible()
        if w<=900:
            expect(page.get_by_role('navigation',name='Main navigation').get_by_role('link',name='Cart, 0 items')).to_be_visible()
        page.goto(BASE)
        # location picker, favourites, save manual mapped address
        page.get_by_role('button',name='Delivering to',exact=False).click()
        d=dialog(page,'Choose delivery location')
        d.get_by_label('Search city or area').fill('Benz Circle')
        d.locator('.location-result').first.click()
        expect(page.locator('#kitchens h3.big')).to_contain_text('Benz Circle')
        assert all(x.startswith(('bezawada','tiffin-tales','spice-route')) for x in cards.evaluate_all('(es)=>es.map(e=>e.dataset.restaurantId)'))
        page.locator('#kitchens .heart').first.click()
        assert state(page)['favourites']
        page.locator('.food-collection .heart').first.click()
        assert state(page)['favouriteDishes']
        page.get_by_role('button',name='Delivering to',exact=False).click()
        d=dialog(page,'Choose delivery location')
        d.get_by_role('button',name='Enter address manually',exact=False).click()
        d=dialog(page,'Delivery address')
        d.get_by_role('button',name='Save address').click()
        expect(d.get_by_role('alert')).to_be_visible()
        d.get_by_label('House / flat / complete address').fill('Test flat 101')
        d.get_by_role('button',name='Save address').click()
        assert state(page)['addresses'][-1]['line']=='Test flat 101'
        page.goto(BASE+'search?q=biryani')
        expect(page.locator('.food-grid .mini').first).to_be_visible()
        assert all(x=='bezawada-biryani' for x in page.locator('.food-grid .mini').evaluate_all('(es)=>es.map(e=>e.dataset.restaurantId)'))
        page.get_by_role('button',name='Clear search',exact=True).click()
        expect(page.get_by_text('Recent searches')).to_be_visible() if state(page)['recentSearches'] else None
        page.get_by_role('button',name='Delivering to',exact=False).click()
        d=dialog(page,'Choose delivery location')
        d.get_by_label('Search city or area').fill('Mumbai')
        d.locator('.location-result').first.click()
        page.goto(BASE)
        expect(page.get_by_text('No restaurants available in',exact=False).first).to_be_visible()
        page.get_by_role('button',name='Delivering to',exact=False).click()
        d=dialog(page,'Choose delivery location')
        d.get_by_text('Test flat 101',exact=False).click()
        assert state(page)['deliveryLocation']['area']=='Benz Circle'
        page.reload()
        assert state(page)['favourites'] and state(page)['favouriteDishes']
        # Menu search, customisations, quantity and checkout
        page.goto(BASE+'r/bezawada-biryani',wait_until='domcontentloaded')
        page.get_by_label('Search the menu').fill('Chicken Dum Biryani')
        expect(page.locator('.dish')).to_have_count(1)
        button(page,'Add Chicken Dum Biryani').click()
        d=dialog(page,'Chicken Dum Biryani')
        d.get_by_text('Full',exact=True).click()
        d.get_by_text('Extra raita',exact=True).click()
        d.get_by_role('button',name='Add item',exact=False).click()
        assert state(page)['cart']['lines'][0]['options']==['Full','Extra raita']
        page.locator('.cartbar').click()
        if w<=900: expect(page.locator('.customer-mobile-nav')).not_to_be_visible()
        button(page,'Add one Chicken Dum Biryani').click()
        assert state(page)['cart']['lines'][0]['qty']==2
        page.get_by_role('button',name='Apply a coupon',exact=False).click()
        d=dialog(page,'Apply a coupon')
        d.get_by_label('Coupon code').fill('INVALID')
        d.locator('form button').click()
        expect(d.get_by_role('alert')).to_have_text('That code is not valid.')
        d.get_by_label('Coupon code').fill('FEAST60')
        d.locator('form button').click()
        assert state(page)['coupon']=='FEAST60'
        page.get_by_label('Note for the kitchen').fill('Less spicy')
        button(page,'Leave at the door').click()
        page.get_by_text('Cash or UPI at the door',exact=True).click()
        page.locator('.checkout-confirm button').click()
        expect(page.locator('.delivery-code .code')).to_have_text(state(page)['orders'][0]['handoverCode'])
        assert state(page)['orders'][0]['payment']=='cod'
        button(page,'Cancel order').click()
        d=dialog(page,'Cancel order?')
        d.get_by_role('button',name='Confirm cancellation').click()
        assert state(page)['orders'][0]['cancelled']
        page.goto(BASE+'orders')
        button(page,'Reorder').click()
        expect(page.locator('.checkout-line')).to_have_count(1)
        button(page,'Schedule').click()
        expect(page.get_by_label('Delivery slot')).to_be_visible()
        page.locator('.checkout-confirm button').click()
        expect(page.locator('h1')).to_have_text('Order scheduled')
        assert state(page)['orders'][0].get('scheduledFor')
        page.goto(BASE+'account')
        expect(page.locator('#favourites .heart').first).to_be_visible()
        page.locator('#favourites').get_by_role('button',name='Dishes',exact=False).click()
        expect(page.locator('#favourites .suggested-food-card').first).to_be_visible()
        if w<=900:
            button(page,'Account menu').click()
            d=dialog(page,'Your account')
            d.get_by_role('button',name='Notifications',exact=False).click()
        else:
            page.get_by_role('button',name='Notifications',exact=False).click()
        d=dialog(page,'Notifications')
        d.get_by_role('button',name='Close').click()
        assert all(n['read'] for n in state(page)['notifications'])
        page.get_by_label('Language',exact=True).last.select_option('te')
        assert state(page)['lang']=='te'
        page.get_by_label('Language',exact=True).last.select_option('en')
        button(page,'Adjust').click()
        d=dialog(page,'Display size')
        d.get_by_text('Extra large',exact=True).click()
        no_overflow(page)
        d.get_by_role('button',name='Done').click()
        page.get_by_role('switch',name='Veg mode').click()
        assert state(page)['vegMode']
        page.goto(BASE+'help')
        page.get_by_label('Search frequently asked questions').fill('refund')
        expect(page.get_by_text('When will I get my refund?')).to_be_visible()
        button(page,'Prepare support request').click()
        expect(page.get_by_role('alert')).to_be_visible()
        page.get_by_label('Message').fill('Demo delivery feedback')
        button(page,'Prepare support request').click()
        expect(page.get_by_role('status').filter(has_text='no message was sent')).to_be_visible()
        button(page,'Account menu').click()
        d=dialog(page,'Your account')
        d.get_by_role('button',name='Sign out').click()
        expect(page.get_by_role('button',name='Continue as',exact=False)).to_be_visible()
        page.get_by_role('button',name='Continue as',exact=False).click()
        expect(page.locator('main')).to_be_visible()
        assert not errors,errors
        ctx.close();print(f'FUNCTIONAL PASS {w}/{theme}/{size}',flush=True)
    # Direct ordering from a suggestion, menu navigation, offers and sheet layout
    ctx,page,errors=setup(browser,390,'light','auto')
    page.goto(BASE+'search?q=Ghee+Roast+Dosa')
    card=page.locator('.suggested-food-card').first
    expect(card).to_be_visible()
    card.get_by_role('button',name='Add Ghee Roast Dosa',exact=True).click()
    assert state(page)['cart']['lines'][0]['qty']==1
    card.get_by_role('button',name='Add one Ghee Roast Dosa').click()
    assert state(page)['cart']['lines'][0]['qty']==2
    card.get_by_role('button',name='Remove one Ghee Roast Dosa').click()
    card.get_by_role('button',name='Remove one Ghee Roast Dosa').click()
    assert not state(page)['cart']['lines']
    page.goto(BASE+'r/biryani-house')
    page.locator('.restaurant-offers').click()
    d=dialog(page,'Restaurant offers')
    expect(d.get_by_text('SWAD50',exact=True)).to_be_visible()
    d.get_by_role('button',name='Close').click()
    page.get_by_label('Jump to menu section').select_option(index=1)
    no_overflow(page)
    assert not errors,errors
    ctx.close();print('FUNCTIONAL PASS quick add, menu jump and offer sheet',flush=True)
    # Delivered review and cart replacement from populated state
    ctx,page,errors=setup(browser,390,'light','auto',True)
    page.goto(BASE+'orders/7002')
    expect(page.get_by_role('radiogroup',name='Rate the food')).to_be_visible()
    page.get_by_role('radiogroup',name='Rate the food').get_by_role('radio',name='5 stars').click()
    page.get_by_role('radiogroup',name='Rate the delivery').get_by_role('radio',name='4 stars').click()
    button(page,'Submit rating').click()
    expect(page.get_by_text('Thanks for rating')).to_be_visible()
    page.goto(BASE+'r/udupi-swad')
    button(page,'Add Ghee Roast Dosa').click()
    d=dialog(page,'Replace cart items?')
    d.get_by_role('button',name='Yes, start fresh').click()
    assert state(page)['cart']['restaurantId']=='udupi-swad'
    assert not errors,errors
    ctx.close();print('FUNCTIONAL PASS review and cross-kitchen cart',flush=True)

if __name__=='__main__':
    p=argparse.ArgumentParser();p.add_argument('--chromium');p.add_argument('--screenshots',type=Path);p.add_argument('--report',type=Path);p.add_argument('--mode',choices=['layout','functional','all'],default='all');args=p.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium)
        if args.mode in ('layout','all'):run_layout(browser,args.screenshots,args.report)
        if args.mode in ('functional','all'):run_functional(browser,args.screenshots)
        browser.close()
