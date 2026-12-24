import {useState} from 'react';
import {Badge,ServerPageControls,useServerPage} from '@swad/ui';
import {inr} from '@swad/shared';
import {connected} from '../services/connected';
type Stock={id:number;name:string;quantity:number|null;threshold:number|null;updated_at:number|null};
export function InventoryManager(){
 const [filter,setFilter]=useState('all');const [q,setQ]=useState('');
 const page=useServerPage<Stock>(connected,'/partner/inventory/page',{restaurant_id:connected.selectedRestaurant,filter,q:q.trim()||undefined});
 const [editing,setEditing]=useState<Stock|null>(null);const [quantity,setQuantity]=useState('');const [threshold,setThreshold]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState('');const [feedback,setFeedback]=useState('');
 async function save(){if(!editing)return;setBusy(true);setErr('');setFeedback('');try{await connected.request('/partner/inventory/'+editing.id,{restaurant_id:connected.selectedRestaurant,quantity:Number(quantity),threshold:Number(threshold),expected_quantity:editing.quantity,expected_threshold:editing.threshold,expected_updated_at:editing.updated_at});setEditing(null);setFeedback('Stock count saved. Customer checkout enforces the new quantity.');page.controls.retry();void connected.refresh(true).catch(()=>{});}catch(e){setErr(e instanceof Error?e.message:'Unable to update stock');}finally{setBusy(false);}}
 return <section className="sc-feature-panel">
   <h2>Inventory counts</h2><p className="m">Count actual remaining portions. This updates checkout availability. A sale or stock change since your page was loaded requires a fresh count before saving.</p>
   <div className="sc-feature-metrics"><div className="sc-feature-panel"><span>Low stock</span><strong>{page.counts.low??'—'}</strong></div><div className="sc-feature-panel"><span>Sold out by stock</span><strong>{page.counts.out??'—'}</strong></div><div className="sc-feature-panel"><span>Not tracked</span><strong>{page.counts.untracked??'—'}</strong></div></div>
   <div className="sc-feature-form"><label className="sc-feature-field">Search dish<input value={q} maxLength={100} onChange={e=>setQ(e.target.value)} placeholder="Dish name"/></label><label className="sc-feature-field">Stock filter<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All dishes</option><option value="low">At or below threshold</option><option value="out">Zero stock</option><option value="untracked">Not tracked</option></select></label></div>
   {feedback&&<p role="status" className="sc-feature-notice">{feedback}</p>}{err&&<p role="alert" className="sc-feature-error">{err}</p>}
   {page.items.map(d=><article className="card" key={d.id} style={{padding:'.85rem',marginBottom:'.5rem'}}><div className="sc-feature-actions" style={{justifyContent:'space-between'}}><b>{d.name}</b><Badge tone={d.quantity===null?'mute':d.quantity<=Number(d.threshold)?'warn':'ok'}>{d.quantity===null?'Not tracked':d.quantity+' remaining'}</Badge></div><p className="m">Threshold: {d.threshold??'—'}</p><button className="btn alt sm" disabled={busy} onClick={()=>{setEditing(d);setQuantity(String(d.quantity??0));setThreshold(String(d.threshold??0));setErr('');}}>Count stock</button></article>)}
   <ServerPageControls page={page.controls} count={page.items.length} noun="dishes"/>
   {editing&&<form className="sc-feature-panel" onSubmit={e=>{e.preventDefault();void save();}}><h3>{editing.name} — Update count</h3><div className="sc-feature-form"><label className="sc-feature-field">Actual remaining portions<input required type="number" min="0" max="1000000" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)}/></label><label className="sc-feature-field">Low stock threshold<input required type="number" min="0" max="1000000" step="1" value={threshold} onChange={e=>setThreshold(e.target.value)}/></label></div><div className="sc-feature-actions"><button className="btn" disabled={busy}>Save count</button><button type="button" className="btn alt" disabled={busy} onClick={()=>{setEditing(null);page.controls.retry();}}>Close & refresh</button></div></form>}
 </section>;
}
type Booking={id:number;restaurantName:string;requestedAt:number;releaseAt:number;status:string;expectedTotal:number;orderId?:number;lines:{name:string;qty:number}[]};
export function KitchenSchedule(){
 const page=useServerPage<Booking>(connected,'/partner/scheduled-orders/page',{restaurant_id:connected.selectedRestaurant});
 const time=(v:number)=>new Date(v).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST';
 return <section className="sc-feature-panel"><h2>Upcoming delivery bookings</h2><p className="m">Pending bookings are not confirmed kitchen orders. Do not prepare them until they are released and appear under Orders. Stock and final prices will be checked on release.</p>
  {page.items.map(b=><article className="card" key={b.id} style={{padding:'.8rem',marginBottom:'.5rem'}}><div className="sc-feature-actions" style={{justifyContent:'space-between'}}><strong>Booking #{b.id}</strong><Badge tone={b.status==='released'?'ok':b.status==='failed'?'bad':'mute'}>{b.status}</Badge></div><p>Target: {time(b.requestedAt)}</p><p className="m">Release: {time(b.releaseAt)} · Estimate {inr(b.expectedTotal)}</p><p className="m">{b.lines.map(l=>l.qty+' × '+l.name).join(', ')}</p>{b.orderId&&<p>Released order #{b.orderId}</p>}</article>)}
  {!page.items.length&&!page.controls.loading&&<p className="m">No bookings for this restaurant.</p>}<ServerPageControls page={page.controls} count={page.items.length} noun="bookings"/>
 </section>;
}
