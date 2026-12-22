export const MINUTE = 6e4;
export const HOUR = 36e5;
export const DAY = 864e5;

/** ₹1,23,456 style currency. */
export const inr = (n: number) => '₹' + Math.round(n || 0).toLocaleString('en-IN');

/** "12 min ago" / "3 h ago". */
export function ago(t: number, now = Date.now()) {
  const m = Math.round((now - t) / MINUTE);
  return m < 60 ? `${m} min ago` : `${Math.round(m / 60)} h ago`;
}

export const sum = <T>(list: T[], pick: (x: T) => number) => list.reduce((s, x) => s + pick(x), 0);

export const withinMs = (t: number, ms: number, now = Date.now()) => now - t < ms;

/** Payouts go out weekly on Monday. */
export function nextWeeklyPayout(from = new Date()) {
  const d = new Date(from);
  d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7));
  return d;
}

export const longDate = (d: Date) =>
  d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short' });

export const shortDateTime = (t: number) =>
  new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];
