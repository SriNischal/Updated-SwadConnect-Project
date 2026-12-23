import { COUPONS, DELIVERY_FEE, DONATION, FREE_DELIVERY_ABOVE, GST_ON_FOOD, PACKAGING_FEE, PLATFORM_FEE } from '../data/content';
import type { Bill, CustomerData, CustomerOrder, Restaurant, TrackStage } from '../types';

export const cartCount = (s: CustomerData) => s.cart.lines.reduce((a, l) => a + l.qty, 0);
export const itemTotal = (s: CustomerData) => s.cart.lines.reduce((a, l) => a + l.unit * l.qty, 0);
export const isFirstOrder = (s: CustomerData) => s.orders.filter((o) => !o.cancelled).length === 0;

export function couponDiscount(s: CustomerData, code = s.coupon) {
  const c = COUPONS.find((x) => x.code === code);
  return c ? c.apply(itemTotal(s), isFirstOrder(s)) : 0;
}

/** Bill shown at checkout. The server must recompute this; never trust client totals. */
export function computeBill(s: CustomerData): Bill {
  const items = itemTotal(s);
  const memberFree = s.member && items >= 149;
  const deliveryWaived = memberFree || items >= FREE_DELIVERY_ABOVE;
  const delivery = DELIVERY_FEE;
  const platform = PLATFORM_FEE;
  const packaging = items ? PACKAGING_FEE : 0;
  const gst = Math.round((items * GST_ON_FOOD) / 100);
  const discount = couponDiscount(s);
  const donation = s.donate ? DONATION : 0;
  const total = items + (deliveryWaived ? 0 : delivery) + platform + packaging + gst - discount + s.tip + donation;
  return { items, delivery, deliveryWaived, platform, packaging, gst, discount, tip: s.tip, donation, total: items ? total : 0 };
}

/** Restaurant list filters on Home. */
export type DietFilter = 'all' | 'veg' | 'egg';
export interface KitchenFilters {
  diet: DietFilter;
  pureVeg: boolean;
  rated4: boolean;
  under30: boolean;
  offers: boolean;
  protein: boolean;
  craving: string | null;
  sort: 'distance' | 'recommended' | 'rating' | 'time' | 'costLow' | 'costHigh';
}

export const matchesText = (r: Restaurant, q: string) => {
  const t = q.toLowerCase();
  return (
    r.name.toLowerCase().includes(t) ||
    r.cuisines.some((c) => c.toLowerCase().includes(t)) ||
    r.menu.some((d) => d.name.toLowerCase().includes(t)) ||
    (t === 'pure veg' && !!r.pureVeg) ||
    (t === 'high protein' && !!r.highProtein)
  );
};

export function filterKitchens(list: Restaurant[], f: KitchenFilters, vegMode: boolean) {
  let L = list.filter(
    (r) =>
      (!vegMode || r.pureVeg || r.menu.some((d) => d.diet === 'veg')) &&
      (f.diet === 'all' || (f.diet === 'veg' ? r.menu.some((d) => d.diet === 'veg') : r.hasEgg)) &&
      (!f.pureVeg || r.pureVeg) &&
      (!f.rated4 || r.rating >= 4) &&
      (!f.under30 || r.eta <= 30) &&
      (!f.offers || !!r.offer) &&
      (!f.protein || r.highProtein) &&
      (!f.craving || matchesText(r, f.craving)),
  );
  const by: Record<KitchenFilters['sort'], (a: Restaurant, b: Restaurant) => number> = {
    distance: (a, b) => a.distanceKm - b.distanceKm,
    recommended: (a, b) => b.rating * 10 - b.eta / 5 - (a.rating * 10 - a.eta / 5),
    rating: (a, b) => b.rating - a.rating,
    time: (a, b) => a.eta - b.eta,
    costLow: (a, b) => a.costForTwo - b.costForTwo,
    costHigh: (a, b) => b.costForTwo - a.costForTwo,
  };
  L = L.slice().sort(by[f.sort]);
  return L;
}

/**
 * Demo tracking: stages advance on a compressed clock (about 90 seconds end to end).
 * Later the stage comes from the order status the restaurant and rider apps report.
 */
export const STAGES: [TrackStage, string, number][] = [
  ['placed', 'Order placed', 0],
  ['preparing', 'Kitchen is preparing', 12],
  ['assigned', 'Rider assigned', 30],
  ['picked', 'Picked up', 45],
  ['arriving', 'On the way', 60],
  ['delivered', 'Delivered', 90],
];

export function trackStage(o: CustomerOrder, now = Date.now()): TrackStage {
  if(o.serverStage)return o.serverStage;
  if (o.scheduledFor) return 'placed';
  const secs = (now - o.placedAt) / 1000;
  let st: TrackStage = 'placed';
  for (const [k, , at] of STAGES) if (secs >= at) st = k;
  return st;
}

export const isLive = (o: CustomerOrder, now = Date.now()) => !o.cancelled && trackStage(o, now) !== 'delivered';
