import {CONNECTED,connected} from '../services/connected';
import type {CustomerOrder,CartLine} from '../types';
import {useServerPage,ServerPageControls} from '@swad/ui';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Badge, ChipTabs, Empty, Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { useCustomer } from '../store/useCustomerStore';
import { STAGES, trackStage } from '../store/selectors';
import { Img, useTick, PhotoLabel } from '../components/Bits';
import { restaurantById } from '../data/catalog';
import { PageHeading, CustomerEmpty } from '../components/CustomerUI';
import { Icon } from '../components/Icon';
import { ScheduledBookings } from './Phase3Services';

export default function Orders() {
  const s = useCustomer();
  const nav = useNavigate();
  const toast = useToast();
  const now = useTick(3000);
  const [filter,setFilter]=useState<'all'|'active'|'scheduled'|'delivered'|'cancelled'>('all');
  const [replace,setReplace]=useState<number|null>(null);
  const [reorderBusy,setReorderBusy]=useState(false);
  const [reorderError,setReorderError]=useState('');
  const state=(o:typeof s.orders[number])=>o.cancelled?'cancelled':o.scheduledFor?'scheduled':trackStage(o,now)==='delivered'?'delivered':'active';
  const remote=useServerPage<CustomerOrder>(connected,"/customer/orders/page",{group:filter==="all"?undefined:filter});
  const total=CONNECTED?(remote.counts.all??0):s.orders.length;
  const visible=CONNECTED?remote.items:s.orders.filter(o=>filter==='all'||state(o)===filter);
  const reorder=async(id:number)=>{
    if(reorderBusy)return;setReorderBusy(true);setReorderError('');
    try{
      if(CONNECTED){
        const current=await connected.request<{restaurantId:string;lines:CartLine[];priceChanged:boolean}>(`/customer/operations/orders/${id}/reorder`);
        useCustomer.setState({cart:{restaurantId:current.restaurantId,lines:current.lines}});
        toast(current.priceChanged?'Current menu prices applied. Review checkout.':'Items added to cart. Review checkout.');
      }else{s.reorder(id);toast('Items added to cart');}
      setReplace(null);nav('/checkout');
    }catch(e){setReorderError(e instanceof Error?e.message:'Could not reorder');}
    finally{setReorderBusy(false);}
  };

  return (
    <div className="orders-page">
      <PageHeading title="Your orders" subtitle="Track deliveries and revisit your favourites."/>
      {reorderError&&<p role="alert" className="sc-feature-error">{reorderError}</p>}
      <ChipTabs value={filter} onChange={setFilter} options={[{value:'all',label:'All',count:total},{value:'active',label:'Active',count:CONNECTED?(remote.counts.active??0):s.orders.filter(o=>state(o)==='active').length},{value:'scheduled',label:'Scheduled'},{value:'delivered',label:'Delivered'},{value:'cancelled',label:'Cancelled'}]}/>
      <div className="sc-feature-actions"><Link className="btn alt sm" to="/account/services/receipts">Order receipts</Link><Link className="btn alt sm" to="/account/services/refunds">Refund help</Link></div>
      {CONNECTED&&filter==='scheduled'?<ScheduledBookings/>:<><div className="orders-list">
      {visible.length ? (
        visible.map((o) => {
          const st = trackStage(o, now);
          const done = st === 'delivered';
          return (
            <article className="card order-card" key={o.id}>
              <div className="order-card-top"><div className="order-photo"><Img src={o.restaurantImage??restaurantById(o.restaurantId)?.img} alt=""/></div><div className="order-card-restaurant"><h2>{o.restaurantName}</h2><PhotoLabel source={o.restaurantImageSource??restaurantById(o.restaurantId)?.imageSource}/><p className="m">#{o.id} · {new Date(o.placedAt).toLocaleString('en-IN', {day:'numeric', month:'short', hour:'numeric', minute:'2-digit'})}</p><b className="order-total">{inr(o.bill.total)}</b></div><div className="order-status">
                {o.cancelled ? (
                  <Badge tone="bad">Cancelled</Badge>
                ) : o.scheduledFor ? (
                  <Badge>Scheduled · {o.scheduledFor}</Badge>
                ) : done ? (
                  <Badge tone="ok">Delivered</Badge>
                ) : (
                  <Badge>{STAGES.find(([k]) => k === st)?.[1]}</Badge>
                )}
              </div></div>
              <p className="m order-line-summary">{o.lines.map((l) => `${l.qty} × ${l.name}`).join(', ')}</p>
              <div className="seg">
                <Link className="btn alt sm" to={`/orders/${o.id}`}>
                  {done || o.cancelled ? 'View details' : 'Track order'}
                </Link>
                {(done || o.cancelled) && (
                  <button
                    className="btn sm"
                    disabled={reorderBusy} onClick={() => {setReorderError('');if(s.cart.lines.length)setReplace(o.id);else void reorder(o.id);}}
                  >
                    {reorderBusy?'Checking availability…':'Reorder'}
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
        <CustomerEmpty icon="bag" title={remote.controls.loading?"Loading orders…":total?"No orders in this category":"No orders yet"} description="Your order history appears here." action={<Link className="btn" to="/">Find something tasty</Link>}/>
      )}
      </div>
      <ServerPageControls page={remote.controls} count={visible.length} noun="orders"/></>}
      {replace!==null&&<Modal title="Replace your cart?" onClose={()=>{if(!reorderBusy)setReplace(null);}} actions={<button className="btn" disabled={reorderBusy} onClick={()=>void reorder(replace)}>{reorderBusy?"Checking…":"Replace and reorder"}</button>}><p>Your current cart will be replaced only after the current menu and stock are checked.</p>{reorderError&&<p role="alert" className="sc-feature-error">{reorderError}</p>}</Modal>}
    </div>
  );
}
