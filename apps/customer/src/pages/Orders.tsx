import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, ChipTabs, Empty, Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { useCustomer } from '../store/useCustomerStore';
import { STAGES, trackStage } from '../store/selectors';
import { useTick } from '../components/Bits';

export default function Orders() {
  const s = useCustomer();
  const nav = useNavigate();
  const toast = useToast();
  const now = useTick(3000);
  const [filter,setFilter]=useState<'all'|'active'|'scheduled'|'delivered'|'cancelled'>('all');
  const [replace,setReplace]=useState<number|null>(null);
  const state=(o:typeof s.orders[number])=>o.cancelled?'cancelled':o.scheduledFor?'scheduled':trackStage(o,now)==='delivered'?'delivered':'active';
  const visible=s.orders.filter(o=>filter==='all'||state(o)===filter);
  const reorder=(id:number)=>{s.reorder(id);setReplace(null);toast('Items added to cart');nav('/checkout');};

  return (
    <div className="orders-page">
      <h1 className="page-title">Your orders</h1>
      <p className="m page-subtitle">Track deliveries, review past orders, or order again.</p>
      <ChipTabs value={filter} onChange={setFilter} options={[{value:'all',label:'All',count:s.orders.length},{value:'active',label:'Active',count:s.orders.filter(o=>state(o)==='active').length},{value:'scheduled',label:'Scheduled'},{value:'delivered',label:'Delivered'},{value:'cancelled',label:'Cancelled'}]}/>
      <div className="orders-list">
      {visible.length ? (
        visible.map((o) => {
          const st = trackStage(o, now);
          const done = st === 'delivered';
          return (
            <article className="card order-card" key={o.id}>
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
                    onClick={() => s.cart.lines.length?setReplace(o.id):reorder(o.id)}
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
            </article>
          );
        })
      ) : (
        <Empty>
          {s.orders.length?'No orders in this category.':<>No orders yet. <Link className="link" to="/">Find something tasty</Link></>}
        </Empty>
      )}
      </div>
      {replace!==null&&<Modal title="Replace your cart?" onClose={()=>setReplace(null)} actions={<button className="btn" onClick={()=>reorder(replace)}>Replace and reorder</button>}><p>Your current cart will be replaced with the items from this order.</p></Modal>}
    </div>
  );
}
