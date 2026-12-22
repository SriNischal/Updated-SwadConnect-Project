import { Link } from 'react-router-dom';
import { Badge, Empty, StatCard, Switch, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { partnerStats, usePartner } from '../store/usePartnerStore';
import { OrderRow } from '../components/OrderRow';
import { DemoControls } from '../components/DemoControls';

const REOPEN = ['', 'In 1 hour', 'In 2 hours', 'Tomorrow morning'];

export default function Overview() {
  const s = usePartner();
  const toast = useToast();
  const t = partnerStats(s);
  const live = s.orders.filter((o) => !['delivered', 'rejected', 'cancelled'].includes(o.st)).slice(0, 4);

  return (
    <>
      <div className="card">
        <div className="head" style={{ alignItems: 'flex-start' }}>
          <div>
            <h1 style={{ margin: 0 }}>{s.p.name}</h1>
            <div className="m" style={{ margin: '0.375rem 0' }}>
              {s.p.area}, {s.p.city} {s.approved ? <Badge tone="ok">Approved</Badge> : <Badge>● Approval pending</Badge>}
            </div>
            {!s.approved && (
              <div style={{ color: 'var(--warn)', maxWidth: '23.75rem' }}>
                Your kitchen is pending. SwadConnect operations must approve it before customers can order.
              </div>
            )}
          </div>
          <div className="status">
            <small>Order status</small>
            <div className="seg" style={{ marginTop: '0.5rem' }}>
              <button className={`chip${s.accepting ? ' on' : ''}`} onClick={() => (s.setAccepting(true), toast('Accepting orders'))}>
                Accepting orders
              </button>
              <button className={`chip${s.accepting ? '' : ' on'}`} onClick={() => (s.setAccepting(false), toast('Store closed'))}>
                Closed
              </button>
            </div>
            {!s.accepting && (
              <div className="m" style={{ marginTop: '0.5rem' }}>
                Reopens{' '}
                <select value={s.reopen} onChange={(e) => s.setReopen(e.target.value)} style={{ width: 'auto', padding: '0.375rem 0.625rem' }} aria-label="Reopens">
                  {REOPEN.map((x) => (
                    <option key={x} value={x}>
                      {x || 'when I open it'}
                    </option>
                  ))}
                </select>
              </div>
            )}
            <div className="m" style={{ marginTop: '0.625rem', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
              <Switch
                checked={s.auto}
                label="Auto-accept new orders"
                onChange={() => {
                  s.toggleAuto();
                  toast(!s.auto ? 'New orders will be accepted automatically' : 'Auto-accept off');
                }}
              />
              Auto-accept new orders
            </div>
          </div>
        </div>
      </div>

      <div className="grid4">
        <StatCard label="₹ Today’s earnings" value={inr(t.today)} hint={`After commission · ${inr(t.week)} this week`} />
        <StatCard label="Delivered today" value={t.del} hint={`${t.placed} orders placed today`} />
        <StatCard label="Live orders" value={t.live} hint={`${t.newc} awaiting acceptance`} />
        <StatCard label="★ Rating" value={t.rating} hint={`${s.reviews.length} reviews · ${s.dishes.length} dishes`} />
      </div>

      <div className="split">
        <div className="card">
          <div className="head">
            <h2>Orders needing you</h2>
            <Link className="link" to="/orders">
              All orders
            </Link>
          </div>
          <div style={{ marginTop: '0.875rem' }}>
            {live.length ? (
              live.map((o) => <OrderRow key={o.id} o={o} />)
            ) : (
              <Empty>
                <b style={{ color: 'var(--ink)' }}>No live orders right now.</b>
                <br />
                New orders appear here the moment they are placed.
              </Empty>
            )}
          </div>
        </div>
        <div className="card">
          <h2>Performance</h2>
          <div className="perf">
            <div>
              <span className="lab">Acceptance rate</span>
              <b>{t.acc}%</b>
              <span className="m">Of orders received</span>
            </div>
            <div>
              <span className="lab">Avg prep time</span>
              <b>{t.prep ? `${t.prep} min` : '—'}</b>
              <span className="m">Accepted to ready</span>
            </div>
            <div>
              <span className="lab">Cancellation rate</span>
              <b>{t.canc}%</b>
              <span className="m">Rejected or cancelled</span>
            </div>
            <div>
              <span className="lab">Avg order value</span>
              <b>{inr(t.aov)}</b>
              <span className="m">{s.orders.filter((o) => o.st === 'delivered').length} delivered</span>
            </div>
          </div>
        </div>
      </div>
      <DemoControls />
    </>
  );
}
