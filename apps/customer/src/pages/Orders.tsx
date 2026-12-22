import { Link, useNavigate } from 'react-router-dom';
import { Badge, Empty, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { useCustomer } from '../store/useCustomerStore';
import { STAGES, trackStage } from '../store/selectors';
import { useTick } from '../components/Bits';

export default function Orders() {
  const s = useCustomer();
  const nav = useNavigate();
  const toast = useToast();
  const now = useTick(3000);

  return (
    <>
      <h1 style={{ fontFamily: 'var(--serif)', fontSize: '2.375rem', margin: '1.75rem 0 1rem' }}>Your orders</h1>
      {s.orders.length ? (
        s.orders.map((o) => {
          const st = trackStage(o, now);
          const done = st === 'delivered';
          return (
            <div className="card" key={o.id}>
              <div className="head">
                <div>
                  <b style={{ fontSize: '1.125rem' }}>{o.restaurantName}</b>
                  <div className="m">
                    #{o.id} · {new Date(o.placedAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · {inr(o.bill.total)}
                  </div>
                </div>
                {o.cancelled ? (
                  <Badge tone="bad">Cancelled</Badge>
                ) : o.scheduledFor ? (
                  <Badge>Scheduled · {o.scheduledFor}</Badge>
                ) : done ? (
                  <Badge tone="ok">Delivered</Badge>
                ) : (
                  <Badge>{STAGES.find(([k]) => k === st)?.[1]}</Badge>
                )}
              </div>
              <p className="m">{o.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}</p>
              <div className="seg">
                <Link className="btn alt sm" to={`/orders/${o.id}`}>
                  {done || o.cancelled ? 'View details' : 'Track order'}
                </Link>
                {(done || o.cancelled) && (
                  <button
                    className="btn sm"
                    onClick={() => {
                      s.reorder(o.id);
                      toast('Items added to cart');
                      nav('/checkout');
                    }}
                  >
                    Reorder
                  </button>
                )}
                {done && !o.rating && (
                  <Link className="btn alt sm" to={`/orders/${o.id}`}>
                    Rate order
                  </Link>
                )}
                {o.rating && <span className="m">You rated {o.rating.food}★</span>}
              </div>
            </div>
          );
        })
      ) : (
        <Empty style={{ padding: '3.75rem' }}>
          No orders yet. <Link to="/">Find something tasty</Link>
        </Empty>
      )}
    </>
  );
}
