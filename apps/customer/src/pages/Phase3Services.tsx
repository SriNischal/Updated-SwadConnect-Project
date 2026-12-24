import {useEffect,useRef,useState} from 'react';
import {Link,useNavigate} from 'react-router-dom';
import {Badge,ServerPageControls,useServerPage} from '@swad/ui';
import {inr} from '@swad/shared';
import {connected} from '../services/connected';
import {useCustomer} from '../store/useCustomerStore';
import type {Bill,CartLine} from '../types';

export function futureIST(minutes:number){return new Date(Date.now()+minutes*60000+5.5*3600000).toISOString().slice(0,16);}
export function parseIST(value:string){return Date.parse(value+':00+05:30');}
const fmt=(value:number)=>new Date(value).toLocaleString('en-IN',{timeZone:'Asia/Kolkata',dateStyle:'medium',timeStyle:'short'})+' IST';
const key=()=>globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36).slice(2);
const err=(e:unknown)=>e instanceof Error?e.message:'Request failed. Please try again.';
type Booking={id:number;restaurantName:string;requestedAt:number;releaseAt:number;expectedTotal:number;status:string;detail:string;orderId?:number;lines:{name:string;qty:number}[]};
export function ScheduledBookings(){
 const page=useServerPage<Booking>(connected,'/customer/scheduled-orders/page');
 const [busy,setBusy]=useState<number|null>(null);const [error,setError]=useState('');
 async function cancel(id:number){setBusy(id);setError('');try{await connected.request('/customer/scheduled-orders/'+id+'/cancel',{});page.controls.retry();}catch(e){setError(err(e));}finally{setBusy(null);}}
 return <section className="sc-feature-panel">
   <div className="sc-feature-section-head"><div><h2>Scheduled bookings</h2><p>Pay on delivery only. A booking is released to the kitchen after stock, price, location and availability are rechecked. The delivery time is a target, not a guarantee.</p></div><Link className="btn alt sm" to="/checkout#schedule">Schedule your cart</Link></div>
   {error&&<p role="alert" className="sc-feature-error">{error}</p>}
   {!page.items.length&&!page.controls.loading&&<p className="m">No scheduled bookings yet. Add dishes to your cart to schedule one.</p>}
   {page.items.map(b=><article key={b.id} className="card" style={{padding:'.9rem',marginBottom:'.6rem'}}>
     <div className="sc-feature-actions" style={{justifyContent:'space-between'}}><strong>#{b.id} · {b.restaurantName}</strong><Badge tone={b.status==='released'?'ok':b.status==='failed'?'bad':'mute'}>{b.status}</Badge></div>
     <p>Delivery target: {fmt(b.requestedAt)}</p><p className="m">Send to kitchen: {fmt(b.releaseAt)} · Quoted total {inr(b.expectedTotal)}</p>
     <p className="m">{b.lines.map(l=>l.qty+' × '+l.name).join(', ')}</p>{b.detail&&<p className="m">{b.detail}</p>}
     {b.status==='pending'&&<button disabled={busy!==null} className="btn alt sm" onClick={()=>void cancel(b.id)}>Cancel booking</button>}
     {b.orderId&&<Link className="btn sm" to={'/orders/'+b.orderId}>Track order #{b.orderId}</Link>}
   </article>)}
   <ServerPageControls page={page.controls} noun="bookings" count={page.items.length}/>
 </section>;
}
type GroupSummary={id:number;name:string;status:string;deadline:number;isHost:boolean};
type Group=GroupSummary&{restaurantId:string;restaurantName:string;inviteCode?:string;revision:number;orderId?:number;members:{name:string;isYou:boolean;lines:CartLine[]}[]};
type GroupQuote={revision:number;bill:Bill;lines:CartLine[]};
export function SharedGroupCart(){
 const s=useCustomer();const nav=useNavigate();
 const page=useServerPage<GroupSummary>(connected,'/customer/group-orders/page');
 const [g,setG]=useState<Group|null>(null);const [name,setName]=useState('');const [deadline,setDeadline]=useState(futureIST(60));
 const [code,setCode]=useState('');const [address,setAddress]=useState(s.addressId||s.addresses[0]?.id||'');
 const [quote,setQuote]=useState<GroupQuote|null>(null);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 const [error,setError]=useState('');const requestKey=useRef({fingerprint:'',id:''});
 const selected=g?.id;const latest=useRef(0);
 const groupPath=(id:number)=>'/customer/group-orders/'+id;
 function show(v:Group){setG(v);setQuote(q=>q?.revision===v.revision?q:null);}
 async function run(fn:()=>Promise<void>){if(busy)return;latest.current++;setBusy(true);setError('');setMessage('');try{await fn();}catch(e){setError(err(e));}finally{setBusy(false);}}
 useEffect(()=>{if(!selected)return;let gone=false;const timer=window.setInterval(()=>{
   if(document.visibilityState==='hidden'||busy)return;const version=latest.current;
   connected.request<Group>(groupPath(selected)).then(v=>{if(!gone&&latest.current===version)show(v);}).catch(()=>{});
 },10000);return()=>{gone=true;clearInterval(timer);};},[selected,busy]);
 async function create(){if(!s.cart.restaurantId||!s.cart.lines.length)throw Error('Add a dish from your chosen restaurant to the personal cart first.');
   const payload={restaurant_id:s.cart.restaurantId,name,deadline:parseIST(deadline)};
   if(!Number.isFinite(payload.deadline))throw Error('Choose a valid deadline.');
   const fp=JSON.stringify(payload);
   if(fp!==requestKey.current.fingerprint)requestKey.current={fingerprint:fp,id:key()};
   const v=await connected.request<Group>('/customer/group-orders',{...payload,request_key:requestKey.current.id});show(v);page.controls.retry();setMessage('Group created. Add your cart items and share the invitation code.');}
 async function loadGroup(id:number){show(await connected.request<Group>(groupPath(id)));setQuote(null);}
 async function saveItems(clear=false){if(!g)return;if(!clear&&g.restaurantId!==s.cart.restaurantId)throw Error('Choose dishes from this group’s restaurant first.');
   if(!clear&&s.cart.lines.length>12)throw Error('Each participant can add up to 12 different cart lines.');
   const v=await connected.request<Group>(groupPath(g.id)+'/items',{lines:clear?[]:s.cart.lines});show(v);setQuote(null);setMessage(clear?'Your contribution removed.':'Your contribution saved. No order has been placed.');}
 return <section className="sc-feature-panel" style={{minWidth:0}}>
   <p className="m">One restaurant, up to eight signed-in participants. Your cart contribution is separate from the personal cart. The host reviews the final quote and pays on delivery; split payment is not supported.</p>
   {error&&<p role="alert" className="sc-feature-error">{error}</p>}{message&&<p role="status" className="sc-feature-notice">{message}</p>}
   <div className="sc-feature-form">
     <form className="sc-feature-field" onSubmit={e=>{e.preventDefault();void run(create);}}>
       <h3>Create a group</h3><p className="m">Choose a restaurant and add dishes before creating your group.</p>
       <label className="sc-feature-field">Group name<input required maxLength={80} value={name} onChange={e=>setName(e.target.value)} placeholder="Friday lunch"/></label>
       <label className="sc-feature-field">Ordering deadline (IST)<input type="datetime-local" value={deadline} required onChange={e=>setDeadline(e.target.value)}/></label>
       <div className="sc-feature-actions"><button className="btn" disabled={busy||!s.cart.restaurantId||!s.cart.lines.length}>Create group</button><Link className="btn alt sm" to="/">Choose food</Link></div>
     </form>
     <form className="sc-feature-field" onSubmit={e=>{e.preventDefault();void run(async()=>{show(await connected.request<Group>('/customer/group-orders/join',{code:code.trim()}));setCode('');setQuote(null);page.controls.retry();});}}>
       <h3>Join a group</h3><label className="sc-feature-field">Invite code<input required value={code} maxLength={80} autoComplete="off" onChange={e=>setCode(e.target.value)}/></label>
       <button className="btn alt" disabled={busy||!code.trim()}>Join group</button>
     </form>
   </div>
   <div className="sc-feature-section-head"><h2>Your groups</h2><button className="btn alt sm" onClick={page.controls.retry}>Refresh list</button></div>
   {page.items.map(v=><button key={v.id} className="btn alt" style={{display:'flex',justifyContent:'space-between',width:'100%',marginBottom:'.35rem',whiteSpace:'normal'}} disabled={busy} onClick={()=>void run(()=>loadGroup(v.id))}><span>{v.name} · {v.isHost?'Host':'Member'}</span><span>{v.status}</span></button>)}
   <ServerPageControls page={page.controls} noun="groups" count={page.items.length}/>
   {g&&<article className="card" style={{padding:'.9rem',marginTop:'.75rem',minWidth:0}}>
     <div className="sc-feature-section-head"><div><h2>{g.name}</h2><p>{g.restaurantName} · {g.status} · {g.members.length}/8 people</p></div><button className="btn alt sm" disabled={busy} onClick={()=>void run(()=>loadGroup(g.id))}>Refresh group</button></div>
     <p className="m">Deadline: {fmt(g.deadline)}</p>
     {g.inviteCode&&g.isHost&&<div className="sc-feature-field"><label>Private invite code</label><input readOnly aria-label="Private invite code" value={g.inviteCode}/><button className="btn alt sm" onClick={()=>void run(async()=>{await navigator.clipboard.writeText(g.inviteCode!);setMessage('Invite code copied. Share it only with intended participants.');})}>Copy invite code</button></div>}
     {g.members.map((m,i)=><div key={i} style={{borderBottom:'1px solid var(--line)',padding:'.55rem 0'}}><b>{m.name}{m.isYou?' (you)':''}</b><p className="m">{m.lines.length?m.lines.map(l=>l.qty+' × '+l.name).join(', '):'No items added'}</p></div>)}
     {g.status==='open'&&<div className="sc-feature-actions" style={{marginTop:'.7rem'}}>
       <Link className="btn alt sm" to={'/r/'+g.restaurantId}>Open restaurant menu</Link>
       <button className="btn sm" disabled={busy||s.cart.restaurantId!==g.restaurantId||!s.cart.lines.length} onClick={()=>void run(()=>saveItems())}>Use my cart items</button>
       <button className="btn alt sm" disabled={busy} onClick={()=>void run(()=>saveItems(true))}>Remove my items</button>
     </div>}
     {g.status==='open'&&g.isHost&&<div style={{marginTop:'.85rem'}}>
       <label className="sc-feature-field">Host delivery address<select value={address} onChange={e=>{setAddress(e.target.value);setQuote(null);}}><option value="">Select a saved address</option>{s.addresses.map(a=><option key={a.id} value={a.id}>{a.label} · {a.area}</option>)}</select></label>
       {!s.addresses.length&&<Link to="/account#addresses" className="btn alt sm">Add a saved address</Link>}
       <div className="sc-feature-actions" style={{marginTop:'.6rem'}}>
         <button className="btn alt" disabled={busy||!address} onClick={()=>void run(async()=>{const v=await connected.request<GroupQuote>(groupPath(g.id)+'/quote',{address_id:address});setQuote(v);})}>Review group total</button>
         <button className="btn bad" disabled={busy} onClick={()=>void run(async()=>{show(await connected.request<Group>(groupPath(g.id)+'/cancel',{}));page.controls.retry();})}>Cancel group</button>
       </div>
       {quote&&<div className="sc-feature-panel" style={{marginTop:'.6rem'}}><b>Server quote: {inr(quote.bill.total)}</b><p className="m">Includes items and delivery charges. The host pays the whole bill by cash on delivery. Review any changed price before proceeding.</p>
         {quote.lines.map(l=><p key={l.key} className="m">{l.qty} × {l.name} · {inr(l.qty*l.unit)}</p>)}
         <button className="btn" disabled={busy||quote.revision!==g.revision} onClick={()=>void run(async()=>{const v=await connected.request<{orderId:number}>(groupPath(g.id)+'/checkout',{address_id:address,expected_total:quote.bill.total,revision:quote.revision});nav('/orders/'+v.orderId);})}>Place group order · {inr(quote.bill.total)}</button>
       </div>}
     </div>}
     {g.orderId&&g.isHost&&<Link className="btn" to={'/orders/'+g.orderId}>View order #{g.orderId}</Link>}
   </article>}
 </section>;
}
type Rewards={points:number;inviteCode?:string;referralApplied:boolean;qualifiedReferrals:number;recent:{id:number;kind:string;points:number;created_at:number}[]};
export function RewardPoints(){
 const [data,setData]=useState<Rewards|null>(null);const [code,setCode]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [message,setMessage]=useState('');
 async function load(){setData(await connected.request<Rewards>('/customer/rewards'));}
 useEffect(()=>{void load().catch(e=>setError(err(e)));},[]);
 async function act(fn:()=>Promise<void>){setBusy(true);setError('');setMessage('');try{await fn();await load();}catch(e){setError(err(e));}finally{setBusy(false);}}
 return <section className="sc-feature-panel"><h2>Swad reward points</h2>
   <p className="m">Earn 10 points per completed delivery from this release onward. Eligible referrals earn 25 points each after the referred customer completes their first order. These are non-cash pilot points, not a wallet, payment method or redeemable balance.</p>
   {error&&<p role="alert" className="sc-feature-error">{error}</p>}{message&&<p role="status">{message}</p>}
   <div className="sc-feature-metrics"><div className="sc-feature-panel"><span>Points earned</span><strong>{data?.points??'—'}</strong></div><div className="sc-feature-panel"><span>Qualified referrals</span><strong>{data?.qualifiedReferrals??'—'}</strong></div></div>
   <div className="sc-feature-actions"><button className="btn alt" disabled={busy} onClick={()=>void act(async()=>{})}>Refresh points</button>{!data?.inviteCode&&<button className="btn" disabled={busy} onClick={()=>void act(async()=>{await connected.request('/customer/rewards/invite',{});})}>Create referral code</button>}</div>
   {data?.inviteCode&&<label className="sc-feature-field">Share your referral code<input readOnly value={data.inviteCode}/></label>}
   {!data?.referralApplied&&<form onSubmit={e=>{e.preventDefault();void act(async()=>{await connected.request('/customer/rewards/referral',{code:code.trim()});setCode('');setMessage('Referral linked. Points are earned after the first completed delivery.');});}}><label className="sc-feature-field">Friend's referral code (before first order)<input required maxLength={80} value={code} onChange={e=>setCode(e.target.value)}/></label><button className="btn alt" disabled={busy||!code.trim()}>Apply referral</button></form>}
   <h3>Recent points activity</h3>{data?.recent.map(x=><p key={x.id}>{x.kind==='delivery'?'Completed delivery':'Qualified referral'} · +{x.points} points <span className="m">· {fmt(x.created_at)}</span></p>)}{data&&!data.recent.length&&<p className="m">No activity yet.</p>}
 </section>;
}
