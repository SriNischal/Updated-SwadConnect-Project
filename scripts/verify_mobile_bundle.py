"""Smoke-test the synced Android web bundles in Chromium, not an Android device.
Requires Playwright installed separately (pip install playwright) and Chromium.
"""
import sys, threading
from http.server import SimpleHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright
import os
ROOT=Path(__file__).resolve().parent.parent
ROUTES={'customer':['/','/search?q=biryani','/orders','/account'],'partner':['/','/menu','/orders','/profile'],'rider':['/','/deliveries','/earnings','/profile'],'admin':['/','/orders','/restaurants','/settings']}
class Handler(SimpleHTTPRequestHandler):
    def do_GET(self):
        actual=Path(self.translate_path(self.path))
        if not actual.is_file() and not Path(urlsplit(self.path).path).suffix:
            self.path='/index.html'
        return super().do_GET()
    def log_message(self,*args):pass

def test_all():
    results=[];failures=[]
    with sync_playwright() as p:
        executable=os.environ.get('SWAD_CHROMIUM')
        browser=p.chromium.launch(headless=True,executable_path=executable or None,args=['--no-sandbox','--disable-dev-shm-usage'])
        for role,routes in ROUTES.items():
            folder=ROOT/'apps'/role/'android/app/src/main/assets/public'
            server=ThreadingHTTPServer(('127.0.0.1',0),lambda *a,**kw:Handler(*a,directory=str(folder),**kw))
            threading.Thread(target=server.serve_forever,daemon=True).start()
            origin=f'http://127.0.0.1:{server.server_port}'
            try:
                for size,width in [('auto',320),('auto',390),('large',390),('extra',430)]:
                    page=browser.new_page(viewport={'width':width,'height':844},is_mobile=True,has_touch=True,device_scale_factor=1)
                    errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
                    page.add_init_script(f"localStorage.setItem('swadconnect-display-size','{size}')")
                    page.route('**/*',lambda route:route.continue_() if route.request.url.startswith(origin) else route.abort())
                    try:
                        for path in routes:
                            page.goto(origin+path,wait_until='domcontentloaded',timeout=20000);page.locator('main').first.wait_for(timeout=10000)
                            page.wait_for_timeout(100)
                            dims=page.evaluate('({width:innerWidth,scroll:document.documentElement.scrollWidth,body:document.body.innerText.length})')
                            if dims['body']<30 or dims['scroll']>dims['width']+2 or errors:failures.append((role,size,width,path,dims,errors[:]))
                            else:results.append((role,size,width,path))
                    except Exception as e:failures.append((role,size,width,str(e)))
                    finally:page.close()
            finally:server.shutdown();server.server_close()
        browser.close()
    print('PASS',len(results),'FAIL',len(failures))
    for fail in failures:print(fail)
    return 1 if failures else 0
if __name__=='__main__':sys.exit(test_all())
