/**
 * Pricing rules used by the prototype. The backend mirrors these in
 * backend/app/services/pricing.py; once the API exists, the server is the
 * source of truth and these become display helpers only.
 */
export interface RateCard {
  base: number;
  perKm: number;
  freeKm: number;
  peak: number;
  peakFromHour: number;
}

export const DEFAULT_RATE_CARD: RateCard = { base: 30, perKm: 7, freeKm: 2, peak: 20, peakFromHour: 18 };

/** [deliveries in a day, bonus in ₹] */
export const BONUS_SLABS: [number, number][] = [
  [5, 50],
  [8, 120],
  [12, 250],
];

export const GST_ON_COMMISSION = 18;

export interface RiderPay {
  b: number; // base
  d: number; // distance
  p: number; // peak
  tip: number;
  t: number; // total
}

export function riderPay(distanceKm: number, at = new Date(), tip = 0, rc: RateCard = DEFAULT_RATE_CARD): RiderPay {
  const b = rc.base;
  const d = Math.max(0, Math.round((distanceKm - rc.freeKm) * rc.perKm));
  const p = at.getHours() >= rc.peakFromHour ? rc.peak : 0;
  return { b, d, p, tip, t: b + d + p + tip };
}

export function restaurantSettlement(orderValue: number, commissionPct: number, gstPct = GST_ON_COMMISSION) {
  const commission = (orderValue * commissionPct) / 100;
  const gst = (commission * gstPct) / 100;
  return { commission, gst, net: orderValue - commission - gst };
}
