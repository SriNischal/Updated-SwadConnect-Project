# Customer app: feature analysis (December 2026)

How the SwadConnect customer app compares with Swiggy, Zomato and EatSure, what the prototype already covers, and what to build next.

## Built in the prototype (static data)

| Area | What works today |
| --- | --- |
| Home (from the sample screens) | Hero with city greeting, live kitchen count and stats; search with popular chips; "Explore by craving" rail; promo strip (late night, SWAD50, free delivery); kitchen list with All / Veg / Egg, Pure veg, Rated 4.0+, Under 30 min, Great offers, sort |
| Added to Home | Live-order banner, "Order again" rail, High-protein picks (protein + kcal), Meals under ₹199, High protein filter, Group order / Schedule / Swad One tiles |
| Location | City switcher (Delhi NCR, Hyderabad, Vijayawada), saved Home/Work addresses, add address |
| Kitchen page | Rating, ETA, distance, cost for two, FSSAI licence, offers, favourites, share, menu search, Veg only, Bestsellers, 20 g+ protein filter, section nav, reviews |
| Dishes | Veg / egg / non-veg marks, bestseller tag, protein and calories, sizes and add-ons, "replace cart?" when switching kitchens |
| Checkout | Address, delivery instructions, Now or Schedule (time slots), kitchen note, "Complete your meal" cross-sell, coupons with eligibility rules, rider tip, ₹3 donation, full bill (delivery waiver, platform, packaging, GST), UPI / card / wallet / pay on delivery |
| Tracking | 6-step timeline, map with moving rider, ETA, **4-digit delivery code** (the same code the rider app asks for), masked call / chat, cancel within 60 s, rating for food and delivery |
| Account | Swad One membership, Swad Money wallet, favourites, addresses, Veg mode, theme, language (English, Hindi, Telugu), referral code, help with FAQ and order-linked support |

## What the market offers that we should add

| Feature | Seen at | Status here | Priority |
| --- | --- | --- | --- |
| Veg mode (app-wide) | Zomato | Built | Done |
| Schedule orders 2 h to 2 days ahead, cancel up to 3 min before | Zomato, Swiggy | Built (slots); cancel window needs backend | P1 backend |
| Group ordering with a shared cart link | Swiggy, Zomato, EatSure | Entry point + modal only | P1 |
| Hide prices for guests in a group order ("Mehmaan mode") | Zomato (announced Oct 2026) | Not built | P3 |
| Order from several kitchens in one checkout (up to 5) | Swiggy (Oct 2026) | Not built; cart is single-kitchen | P2 |
| High-protein / healthy category with nutrition shown | Swiggy EatRight, Zomato Healthy Mode | Built (protein, kcal, filters) | Done; add a "healthy score" later |
| Ingredient and cooking-method transparency | Swiggy (Apr 2026) | Not built | P3 |
| Healthy meal subscriptions | Zomato | Not built | P3 |
| Budget store (₹99 meals) | Swiggy 99 Store | "Meals under ₹199" rail | Done (static) |
| Food delivered to your train seat (search by train number) | Swiggy with IRCTC | Not built | P3, needs IRCTC partnership |
| Long-distance delivery from favourite kitchens (up to 40 km) | Zomato Limitless (Nov 2026) | Not built | P3 |
| Membership with free delivery and extra offers | Swiggy One, Zomato Gold | Swad One (static) | P1 backend |
| Conversational / AI ordering (voice bot, ChatGPT/Claude/Gemini via MCP) | Zomato pilot, Swiggy (Jan 2026) | Not built | P3; the API you are designing can later be exposed as an MCP server |
| Corporate meal budgets and monthly invoicing | Zomato for Enterprise | Not built | P3 |
| Fee for cash on delivery | Zomato (Sep 2026) | Not charged; bill supports adding it | Business decision |

## Still needed for a real launch (any food app)

1. **OTP sign-in** (customer role in `/auth/otp/*`) and a guest browse mode.
2. **Server-side pricing**: `/customer/cart/quote` recomputes every rupee; never trust client totals.
3. **Payments**: UPI intent and collect, cards through a gateway, refunds to source or Swad Money, idempotent order creation.
4. **Live tracking**: order status from the partner and rider apps, rider GPS over SSE or WebSocket.
5. **Maps**: address autocomplete, pin drop, serviceability radius per kitchen.
6. **Notifications**: push, SMS and WhatsApp for order updates.
7. **Images**: replace the Unsplash sample URLs with restaurant uploads on a CDN.
8. **Accessibility and languages**: full translation files (only key strings are translated today), screen-reader pass.
9. **Trust**: FSSAI numbers from partner onboarding, hygiene ratings, review moderation.

## Sources

- [Swiggy EatRight: 1 in 9 orders, high-protein growth (Jan 2026)](https://www.swiggy.com/corporate/?p=16696)
- [Swiggy EatRight ingredient and cooking-method transparency (Apr 2026)](https://www.swiggy.com/corporate/press-release/this-world-health-day-swiggy-enhances-eatright-offering-with-ingredient-and-cooking-method-transparency/)
- [Swiggy Food on Train: Search by Train and 99 Store widget](https://www.swiggy.com/corporate/?p=18160)
- [Swiggy ordering inside ChatGPT and Claude via MCP](https://www.swiggy.com/corporate/press-release/swiggy-now-lets-you-order-food-dineout-and-shop-on-instamart-directly-inside-chatgpt-and-claude/)
- [Swiggy multi-restaurant ordering for up to five eateries (Oct 2026)](https://telanganatoday.com/swiggy-launches-multi-restaurant-ordering-for-up-to-five-eateries)
- [Zomato Order Scheduling](https://startuptalky.com/news/zomato-introduces-order-scheduling)
- [Zomato Veg Mode (App Store listing)](https://apps.apple.com/app/id434613896)
- [Zomato Healthy Subscriptions and AI voice bot pilot](https://inc42.com/?p=564606)
- [Zomato Limitless Delivery up to 40 km (Nov 2026)](https://www.newsbytesapp.com/news/business/zomato-s-limitless-delivery-brings-food-from-40km-away/story)
- [Zomato "Mehmaan mode" (Oct 2026)](https://trak.in/stories/zomato-users-can-now-hide-prices-for-guests-to-order-mehmaan-mode/)
- [Zomato pay-on-delivery fee (Sep 2026)](https://www.businesstoday.in/india/story/zomato-adds-a-new-charge-for-cash-payments-heres-what-customers-choosing-cod-need-to-know-555369-2026-09-14)
- [Swiggy and Zomato group ordering](https://yourstory.com/2024/08/zomato-swiggy-unveil-group-ordering-feature)
- [EatSure multi-restaurant group ordering](https://www.verdictfoodservice.com/?p=95811)
