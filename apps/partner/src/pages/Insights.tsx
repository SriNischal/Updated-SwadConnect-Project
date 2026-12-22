import { Empty, StatCard } from '@swad/ui';
import { inr } from '@swad/shared';
import { partnerStats, usePartner } from '../store/usePartnerStore';

const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? ' am' : ' pm'}`;

export default function Insights() {
  const s = usePartner();
  const t = partnerStats(s);
  const D = s.orders.filter((o) => o.st === 'delivered');

  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() - 6 + i);
    return { l: d.toLocaleDateString('en-IN', { weekday: 'short' }), k: d.toDateString(), v: 0 };
  });
  D.forEach((o) => {
    const d = days.find((x) => x.k === new Date(o.at).toDateString());
    if (d) d.v += o.sub;
  });
  const max = Math.max(1, ...days.map((d) => d.v));

  const top: Record<string, number> = {};
  const hrs: Record<number, number> = {};
  s.orders.forEach((o) => {
    const h = new Date(o.at).getHours();
    hrs[h] = (hrs[h] || 0) + 1;
    if (o.st === 'rejected' || o.st === 'cancelled') return;
    const m = /^(\d+) × (.+)$/.exec(o.items);
    if (m) top[m[2]] = (top[m[2]] || 0) + +m[1];
  });
  const topDishes = Object.entries(top)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
  const peak = Object.entries(hrs).sort((a, b) => b[1] - a[1])[0];
  const n = s.orders.length;
  const funnel: [string, number][] = [
    ['Orders received', n],
    ['Accepted', s.orders.filter((o) => o.st !== 'placed' && o.st !== 'rejected').length],
    ['Delivered', D.length],
  ];

  return (
    <>
      <h1>Insights</h1>
      <div className="grid4">
        <StatCard label="Sales" value={inr(days.reduce((a, d) => a + d.v, 0))} hint={`${D.length} delivered orders`} />
        <StatCard label="Avg order value" value={inr(t.aov)} />
        <StatCard label="Bad orders" value={`${t.canc}%`} hint="Rejected or cancelled" />
        <StatCard label="Busiest hour" value={peak ? hourLabel(+peak[0]) : '—'} hint={peak ? `${peak[1]} orders` : 'No data yet'} />
      </div>
      <div className="split">
        <div className="card">
          <h2>Sales by day</h2>
          <div style={{ display: 'flex', gap: '0.625rem', alignItems: 'end', height: '10rem', marginTop: '0.875rem' }}>
            {days.map((d) => (
              <div key={d.k} style={{ flex: 1, textAlign: 'center' }}>
                <div title={inr(d.v)} style={{ height: Math.max(3, (d.v / max) * 120), background: 'var(--acc)', borderRadius: '0.375rem 0.375rem 0 0' }} />
                <div className="m">{d.l}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="card">
          <h2>Order funnel</h2>
          <div className="hbars" style={{ marginTop: '0.625rem' }}>
            {funnel.map(([l, v]) => (
              <div className="r" key={l}>
                <span className="m" style={{ width: '6.875rem' }}>
                  {l}
                </span>
                <i>
                  <u style={{ width: `${n ? (v / n) * 100 : 0}%` }} />
                </i>
                <span className="m">{v}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Top dishes</h2>
        {topDishes.length ? (
          topDishes.map(([k, v], i) => (
            <div className="dish" key={k}>
              <b style={{ width: '1.5rem' }}>{i + 1}</b>
              <div className="g">{k}</div>
              <span className="m">{v} sold</span>
            </div>
          ))
        ) : (
          <Empty style={{ marginTop: '0.625rem' }}>Top dishes appear after your first orders.</Empty>
        )}
      </div>
    </>
  );
}
