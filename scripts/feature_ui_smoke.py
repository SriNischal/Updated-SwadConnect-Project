"""Test the new feature center pages at mobile, tablet and desktop widths.
Run all four Vite apps with VITE_USE_MOCKS=true for isolated preview tests.
Usage: python scripts/feature_ui_smoke.py --chromium /usr/bin/chromium
"""
import argparse
from playwright.sync_api import sync_playwright, expect

APPS={
    'customer':(5184,'/account/services',['payments','wallet','receipts','refunds','schedule','group','tracking','location','rewards','notifications','support-chat','security','diet']),
    'partner':(5182,'/tools',['verification','service-area','inventory','customizations','handover','banking','reports','campaigns','staff-access','alerts']),
    'rider':(5183,'/tools',['navigation','proof','communication','cash','payout','performance','documents','safety','alerts']),
    'admin':(5181,'/tools',['dispatch','zones','pricing','payments','refunds','settlements','campaigns','content','notifications','loyalty','recommendations','verification','risk','roles','reports','request-review','audit','forecast','support-automation','languages','integrations'])
}
WIDTHS=[320,390,767,768,1024,1440,1600]
def assert_layout(page,role,path,w):
    info=page.evaluate("""() => ({width:innerWidth, scroll:document.documentElement.scrollWidth,
        outside:[...document.querySelectorAll('.sc-feature-page a,.sc-feature-page button,.sc-feature-page input,.sc-feature-page select,.sc-feature-page textarea,.sc-feature-page .sc-feature-panel,.dialog-card')].filter(e=>e.getClientRects().length&&(e.getBoundingClientRect().right>innerWidth+2||e.getBoundingClientRect().left< -2)).map(e=>[e.tagName,e.textContent?.trim().slice(0,60)])})""")
    assert info['scroll'] <= w+2 and not info['outside'], (role,path,w,info)

def fill_preview(page):
    form=page.locator('.sc-feature-page form')
    for input in form.locator('input:not([type=checkbox])').all():
        if input.input_value():continue
        kind=input.get_attribute('type')
        if kind=='number': input.fill(input.get_attribute('min') or '1')
        elif kind=='date': input.fill('2099-01-01')
        elif kind=='time': input.fill('12:00')
        else:input.fill('Example test')
    for select in form.locator('select').all():
        if not select.input_value():select.select_option(index=1)
    for box in form.locator('input[type=checkbox][required]').all():box.check()

def run(browser):
    total=0
    for role,(port,base,modules) in APPS.items():
        origin=f'http://localhost:{port}'
        context=browser.new_context(viewport={'width':320,'height':900},accept_downloads=True)
        context.route('**/*',lambda r:r.continue_() if r.request.url.startswith(origin) else r.abort())
        page=context.new_page();errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        for width in WIDTHS:
            page.set_viewport_size({'width':width,'height':900})
            page.goto(origin+base,wait_until='domcontentloaded')
            expect(page.locator('.sc-feature-grid')).not_to_have_count(0)
            expect(page.locator('.sc-feature-tile')).to_have_count(len(modules))
            assert_layout(page,role,base,width)
            if width==320:
                category=page.locator('.sc-feature-filters button').nth(1);category.click()
                assert page.locator('.sc-feature-tile').count()<len(modules)
                page.get_by_role('button',name='All',exact=True).click()
                expect(page.locator('.sc-feature-tile')).to_have_count(len(modules))
                page.locator('.sc-feature-tile').first.click()
                expect(page.locator('.sc-feature-back')).to_be_visible()
            total+=1
            for module in modules:
                path=base+'/'+module
                page.goto(origin+path,wait_until='domcontentloaded')
                expect(page.locator('.sc-feature-heading h1')).to_be_visible()
                assert_layout(page,role,path,width)
                if width==320 and page.locator('.sc-feature-page form').count():
                    fill_preview(page)
                    page.get_by_role('button',name='Review draft').click()
                    expect(page.get_by_role('dialog',name='Review UI draft')).to_be_visible()
                    assert_layout(page,role,path,width)
                    page.get_by_role('button',name='Back to edit').click()
                    expect(page.get_by_role('dialog')).to_have_count(0)
                    page.get_by_role('button',name='Reset',exact=True).click()
                if width==390:
                    export=page.get_by_role('button',name='Export CSV')
                    if export.count() and export.is_enabled():
                        with page.expect_download() as download: export.click()
                        assert download.value.suggested_filename.endswith('.csv')
                total+=1
            print(f'{role}: {width}px passed ({len(modules)} modules + index)',flush=True)
        assert not errors,(role,errors)
        context.close()
    print(f'PASS: {total} route/viewport checks plus preview forms, category filters and available CSV exports',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser();parser.add_argument('--chromium');args=parser.parse_args()
    with sync_playwright() as pw:
        browser=pw.chromium.launch(executable_path=args.chromium,args=['--no-sandbox'])
        run(browser);browser.close()
