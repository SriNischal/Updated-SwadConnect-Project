import { CONNECTED, connected } from '../services/connected';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import { LiveOrderTracking, Badge, Empty, Modal, useToast } from '@swad/ui';
import { LIVE_ORDER_STATUSES, ago, inr, type OrderStatus } from '@swad/shared';
import { useAdmin } from '../store/useAdminStore';
import { ORDER_LABEL, restaurantName, riderName, statusTone } from '../store/selectors';
import { Table } from '../components/Table';
import { Filters, ListSummary, PageHeader, SearchField } from '../components/AdminUI';

const REASONS = ['Restaurant closed', 'No rider available', 'Customer request', 'Suspected fraud', 'Item unavailable'];

export default function Orders() {
  const s = useAdmin();
  const toast = useToast();
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [q, setQ] = useState('');
  const [viewId, setViewId] = useState<number | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [reason, setReason] = useState(REASONS[0]);

  const query = q.trim().toLowerCase();
  const list = s.orders.filter(
    (o) =>
      (filter === 'all' || o.st === filter) &&
      (!query || String(o.id).includes(query) || o.cust.toLowerCase().includes(query) || restaurantName(s, o.rest).toLowerCase().includes(query)),
  );
  const onlineRiders = s.riders.filter((r) => r.kyc === 'verified' && r.on);
  const view = s.orders.find((o) => o.id === viewId);

  const tabs = [
    { value: 'all' as const, label: 'All', count: s.orders.length },
    ...(Object.keys(ORDER_LABEL) as OrderStatus[]).map((k) => ({ value: k, label: ORDER_LABEL[k], count: s.orders.filter((o) => o.st === k).length })),
  ];

  return (
    <>
      <PageHeader title="Orders" description="Track orders, assign riders and manage cancellations."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/dispatch">Dispatch control</Link><Link className="btn alt sm" to="/tools/refunds">Refund review</Link></div>
      <section className="card admin-list-panel">
        <div className="admin-list-toolbar">
          <Filters label="Order status" value={filter} options={tabs} onChange={setFilter} compact/>
          <SearchField label="Search orders" value={q} onChange={setQ} placeholder="Order ID, customer, restaurant"/>
          <ListSummary count={list.length} total={s.orders.length} noun="orders"/>
        </div>
        {list.length ? (
          <Table head={['Order', 'Customer', 'Restaurant', 'Total', 'Payment', 'Rider', 'Status', '']}>
            {list.map((o) => (
              <tr key={o.id}>
                <td>
                  <b>#{o.id}</b>
                  <div className="m">{ago(o.at)}</div>
                </td>
                <td>{o.cust}</td>
                <td>{restaurantName(s, o.rest)}</td>
                <td>{inr(o.total)}</td>
                <td>{o.pay === 'cod' ? 'Cash' : 'Online'}</td>
                <td>
                  {o.rider ? (
                    riderName(s, o.rider)
                  ) : o.st === 'accepted' || o.st === 'ready' ? (
                    <select
                      aria-label={`Assign rider to order #${o.id}`}
                      value=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        s.assignRider(o.id, +e.target.value);
                        toast('Rider assigned');
                      }}
                    >
                      <option value="">Assign…</option>
                      {onlineRiders.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.n}
                        </option>
                      ))}
                    </select>
                  ) : (
                    '—'
                  )}
                </td>
                <td>
                  <Badge tone={statusTone(o.st)}>{ORDER_LABEL[o.st]}</Badge>
                </td>
                <td>
                  <span className="seg admin-row-actions">
                    <button className="btn alt sm" aria-label={`View order #${o.id}`} onClick={() => setViewId(o.id)}>
                      View
                    </button>
                    {LIVE_ORDER_STATUSES.includes(o.st) && (
                      <button className="btn bad sm" aria-label={`Cancel order #${o.id}`} onClick={() => setCancelId(o.id)}>
                        Cancel
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No orders match.</Empty>
        )}
      </section>

      {view && (
        <Modal title={`Order #${view.id}`} closeLabel="Close" onClose={() => setViewId(null)} width={520}>
          {CONNECTED&&view.rider&&!["delivered","cancelled","rejected"].includes(view.st)&&<LiveOrderTracking key={view.id} client={connected} orderId={view.id} browserKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY}/>}
          <div className="order-detail-status"><Badge tone={statusTone(view.st)}>{ORDER_LABEL[view.st]}</Badge><b>{inr(view.total)}</b></div>
          <dl className="admin-detail-grid">
            <div><dt>Customer</dt><dd>{view.cust}</dd></div>
            <div><dt>Restaurant</dt><dd>{restaurantName(s, view.rest)}</dd></div>
            <div><dt>Payment</dt><dd>{view.pay === 'cod' ? 'Cash on delivery' : 'Paid online'}</dd></div>
            <div><dt>Rider</dt><dd>{riderName(s, view.rider) ?? 'Not assigned'}</dd></div>
            <div><dt>Items</dt><dd>{inr(view.sub)}</dd></div>
            <div><dt>Delivery fee</dt><dd>{inr(view.fee)}</dd></div>
          </dl>
          <div className="lab" style={{ marginTop: '0.75rem' }}>
            Timeline
          </div>
          <div className="tl">
            {view.ev.map(([st, t], i) => (
              <div key={i}>
                {ORDER_LABEL[st]} <span className="m">{ago(t)}</span>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {cancelId !== null && (
        <Modal
          title={`Cancel order #${cancelId}`}
          closeLabel="Close"
          onClose={() => setCancelId(null)}
          actions={
            <button
              className="btn bad"
              onClick={() => {
                s.cancelOrder(cancelId, reason);
                setCancelId(null);
                toast('Order cancelled');
              }}
            >
              Cancel and refund
            </button>
          }
        >
          <label className="lab" htmlFor="c_r">
            Reason
          </label>
          <select id="c_r" value={reason} onChange={(e) => setReason(e.target.value)}>
            {REASONS.map((r) => (
              <option key={r}>{r}</option>
            ))}
          </select>
          <p className="m">Online payments are refunded in full.</p>
        </Modal>
      )}
    </>
  );
}
