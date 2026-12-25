import {CaseDialog} from './AdminOperations';
import { CONNECTED, connected } from '../services/connected';
import { Link } from 'react-router-dom';
import { useState } from 'react';
import {useServerPage,ServerPageControls} from '@swad/ui';
import type { Order,Rider } from '../types';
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
  const [q, setQ] = useState(()=>new URLSearchParams(window.location.search).get('q')??'');
  const [viewId, setViewId] = useState<number | null>(null);
  const [cancelId, setCancelId] = useState<number | null>(null);
  const [reason, setReason] = useState(REASONS[0]);
  const [caseOrder,setCaseOrder]=useState<number|null>(null);
  const [busy,setBusy]=useState(false);const [cancelError,setCancelError]=useState('');

  const [assignId,setAssignId]=useState<number|null>(null);
  const [riderQuery,setRiderQuery]=useState('');
  const remote=useServerPage<Order>(connected,"/admin/orders/page",{status:filter==='all'?undefined:filter,q:q.trim()||undefined});
  const candidates=useServerPage<Rider>(connected,"/admin/riders/page",{order_id:assignId??undefined,q:riderQuery.trim()||undefined},CONNECTED&&assignId!==null);
  const changeFilter=setFilter;
  const changeQuery=setQ;
  const query = q.trim().toLowerCase();
  const localList = s.orders.filter(
    (o) =>
      (filter === 'all' || o.st === filter) &&
      (!query || String(o.id).includes(query) || o.cust.toLowerCase().includes(query) || restaurantName(s, o.rest).toLowerCase().includes(query)),
  );
  const list=CONNECTED?remote.items:localList;
  const onlineRiders = s.riders.filter((r) => r.kyc === 'verified' && r.on);
  const view = (CONNECTED?list:s.orders).find((o) => o.id === viewId);
  const restName=(o:Order)=>o.restaurantName??restaurantName(s,o.rest);
  const driverName=(o:Order)=>o.riderName??riderName(s,o.rider);

  const tabs = [
    { value: 'all' as const, label: 'All', count: CONNECTED?(remote.counts.all??0):s.orders.length },
    ...(Object.keys(ORDER_LABEL) as OrderStatus[]).map((k) => ({ value: k, label: ORDER_LABEL[k], count: CONNECTED?(remote.counts[k]??0):s.orders.filter((o) => o.st === k).length })),
  ];

  return (
    <>
      <PageHeader title="Orders" description="Track orders, assign riders and manage cancellations."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/dispatch">Dispatch control</Link><Link className="btn alt sm" to="/tools/refunds">Refund review</Link>{CONNECTED&&<Link className="btn alt sm" to="/tools/order-cases">Order exceptions</Link>}</div>
      <section className="card admin-list-panel">
        <div className="admin-list-toolbar">
          <Filters label="Order status" value={filter} options={tabs} onChange={changeFilter} compact/>
          <SearchField label="Search orders" value={q} onChange={changeQuery} placeholder="Order ID, customer, restaurant"/>
          {!CONNECTED&&<ListSummary count={list.length} total={s.orders.length} noun="orders"/>}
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
                <td>{restName(o)}</td>
                <td>{inr(o.total)}</td>
                <td>{o.pay === 'cod' ? 'Cash' : 'Online'}</td>
                <td>
                  {o.rider ? (
                    driverName(o)
                  ) : o.st === 'accepted' || o.st === 'ready' ? (
                    CONNECTED?<button className="btn alt sm" onClick={()=>{setAssignId(o.id);setRiderQuery("");}}>Assign…</button>:<select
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
                    {LIVE_ORDER_STATUSES.includes(o.st) && (!CONNECTED||(o.st!=='picked'&&!o.pickupConfirmed)) && (
                      <button className="btn bad sm" aria-label={`Cancel order #${o.id}`} onClick={() => {setCancelId(o.id);setCancelError('');}}>
                        Cancel
                      </button>
                    )}
                    {CONNECTED&&LIVE_ORDER_STATUSES.includes(o.st)&&<button className="btn alt sm" onClick={()=>setCaseOrder(o.id)}>Exception case</button>}
                  </span>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>{remote.controls.loading?"Loading orders…":"No orders match."}</Empty>
        )}
        <ServerPageControls page={remote.controls} count={list.length} noun="orders"/>
      </section>

      {assignId!==null&&<Modal title={`Assign rider · #${assignId}`} onClose={()=>setAssignId(null)} closeLabel="Close">
        <SearchField label="Search eligible riders" value={riderQuery} onChange={setRiderQuery} placeholder="Rider name or vehicle"/>
        {candidates.items.map(r=><div className="seg" key={r.id} style={{justifyContent:'space-between',padding:'.5rem 0'}}><span>{r.n} · {r.veh}</span><button className="btn sm" disabled={busy} onClick={async()=>{setBusy(true);try{await connected.command('assignRider',[assignId,r.id]);setAssignId(null);remote.controls.retry();}catch{}finally{setBusy(false);}}}>Assign</button></div>)}
        {!candidates.items.length&&!candidates.controls.loading&&<Empty>No eligible riders match.</Empty>}
        <ServerPageControls page={candidates.controls} count={candidates.items.length} noun="riders"/>
      </Modal>}
      {view && (
        <Modal title={`Order #${view.id}`} closeLabel="Close" onClose={() => setViewId(null)} width={520}>
          {CONNECTED&&view.rider&&!["delivered","cancelled","rejected"].includes(view.st)&&<LiveOrderTracking key={view.id} client={connected} orderId={view.id} browserKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY}/>}
          <div className="order-detail-status"><Badge tone={statusTone(view.st)}>{ORDER_LABEL[view.st]}</Badge><b>{inr(view.total)}</b></div>
          <dl className="admin-detail-grid">
            <div><dt>Customer</dt><dd>{view.cust}</dd></div>
            <div><dt>Restaurant</dt><dd>{restName(view)}</dd></div>
            <div><dt>Payment</dt><dd>{view.pay === 'cod' ? 'Cash on delivery' : 'Paid online'}</dd></div>
            <div><dt>Rider</dt><dd>{driverName(view) ?? 'Not assigned'}</dd></div>
            <div><dt>Items</dt><dd>{inr(view.sub)}</dd></div>
            <div><dt>Delivery fee</dt><dd>{inr(view.fee)}</dd></div>
          </dl>
          <div className="lab" style={{ marginTop: '0.75rem' }}>
            Timeline
          </div>
          <div className="tl">
            {view.ev.map(([st, t], i) => (
              <div key={i}>
                {String(st)==='rider_released'?'Rider released before pickup':String(st)==='delivery_code_reissued'?'Customer delivery code reissued':ORDER_LABEL[st]??String(st)} <span className="m">{ago(t)}</span>
              </div>
            ))}
          </div>
        </Modal>
      )}

      {caseOrder!==null&&<CaseDialog orderId={caseOrder} close={()=>setCaseOrder(null)} onChanged={remote.controls.retry}/>}
      {cancelId !== null && (
        <Modal
          title={`Cancel order #${cancelId}`}
          closeLabel="Close"
          onClose={() => setCancelId(null)}
          actions={
            <button
              className="btn bad"
              disabled={busy}
              onClick={async () => {
                setBusy(true);setCancelError('');
                try{if(CONNECTED)await connected.command('cancelOrder',[cancelId,reason]);else s.cancelOrder(cancelId,reason);
                setCancelId(null);remote.controls.retry();toast('Order cancelled');}catch(e){setCancelError(e instanceof Error?e.message:'Unable to cancel order');}finally{setBusy(false);}
              }}
            >
              {busy?"Cancelling…":"Confirm cancellation"}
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
          <p className="m">Cancellation does not submit a refund. Eligible captured online payments appear in Refund review. After collection, open an exception case instead.</p>{cancelError&&<p role="alert" className="sc-feature-error">{cancelError}</p>}
        </Modal>
      )}
    </>
  );
}
