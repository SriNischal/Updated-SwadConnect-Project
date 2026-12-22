"""Optional layout smoke test; install playwright separately. Start npm run dev first."""
import argparse
import asyncio
from playwright.async_api import async_playwright

ROUTES = {
    "admin": (5181, ["/", "/orders", "/restaurants", "/riders", "/customers", "/payouts", "/support", "/settings"]),
    "partner": (5182, ["/", "/orders", "/reviews", "/menu", "/insights", "/payouts", "/offers", "/ads", "/staff", "/help", "/profile"]),
    "rider": (5183, ["/", "/deliveries", "/earnings", "/incentives", "/profile", "/help"]),
    "customer": (5184, ["/", "/r/biryani-house", "/search?q=biryani", "/checkout", "/orders", "/account", "/help"]),
}

async def check(browser, app, port, routes, width, offline_assets, display_size):
    page = await browser.new_page(viewport={"width": width, "height": 844})
    await page.add_init_script(f"localStorage.setItem('swadconnect-display-size', '{display_size}')")
    origin = f"http://localhost:{port}"
    if offline_assets:
        await page.route("**/*", lambda route: route.continue_() if route.request.url.startswith(origin) else route.abort())
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        for route in routes:
            await page.goto(origin + route, wait_until="domcontentloaded")
            await page.locator("main").wait_for()
            if app == "customer" and route == "/checkout" and not await page.locator(".co").count():
                await page.goto(origin + "/r/biryani-house")
                await page.locator(".dish .addbtn").first.click()
                if await page.get_by_role("dialog").count():
                    await page.get_by_role("button", name="Add item").click()
                await page.locator(".cartbar").click()
                await page.locator(".co").wait_for()
            viewport, page_width = await page.evaluate(
                "[document.documentElement.clientWidth, document.documentElement.scrollWidth]"
            )
            assert page_width <= viewport + 1, f"{app} {width}px {route}: horizontal overflow ({page_width}px)"
        assert not errors, f"{app} {width}px: {errors}"
        print(f"PASS {app} {width}px ({display_size}) — {len(routes)} routes")
    finally:
        await page.close()

async def main(args):
    async with async_playwright() as p:
        options = {"args": ["--no-sandbox"]} if args.no_sandbox else {}
        if args.browser_executable:
            options["executable_path"] = args.browser_executable
        browser = await p.chromium.launch(**options)
        try:
            for size in args.display_sizes:
                for width in args.widths:
                    await asyncio.gather(*[
                        check(browser, app, port, routes, width, args.offline_assets, size)
                        for app, (port, routes) in ROUTES.items()
                    ])
        finally:
            await browser.close()

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--widths", nargs="+", type=int, default=[320, 390, 768, 1440])
    parser.add_argument("--display-sizes", nargs="+", choices=["auto", "comfortable", "large", "extra"], default=["auto"], help="Test one or more app display settings")
    parser.add_argument("--offline-assets", action="store_true", help="Block external font/photo requests")
    parser.add_argument("--browser-executable", help="Optional installed Chromium executable")
    parser.add_argument("--no-sandbox", action="store_true", help="Only if required in an isolated CI environment")
    asyncio.run(main(parser.parse_args()))
