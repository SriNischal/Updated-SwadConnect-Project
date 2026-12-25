import {useCallback,useEffect,useRef,useState} from 'react';
import {Link,useSearchParams} from 'react-router-dom';
import {Badge,Modal,PhoneVerification,ServerPageControls,useServerPage} from '@swad/ui';
import {inr} from '@swad/shared';
import {connected} from '../services/connected';
import type {Bill,CustomerOrder} from '../types';
import {PageHeading,SectionHeading} from '../components/CustomerUI';
import {Icon} from '../components/Icon';

const ROOT='/customer/operations';
export const issueTopics=['Missing or wrong item','Order delayed','Food quality','Payment or refund','Rider behaviour','Cancellation help','Unable to receive order','Something else'] as const;
const reasons=['Ordered by mistake','Change of plans','Incorrect address','Payment concern','Delivery taking too long','Other'];
const errorText=(e:unknown)=>e instanceof Error?e.message:'Unable to complete the request';
const makeKey=()=>typeof crypto.randomUUID==='function'?crypto.randomUUID():Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
const date=(t:number)=>new Date(t).toLocaleString('en-IN',{dateStyle:'medium',timeStyle:'short',timeZone:'Asia/Kolkata'});
type Ticket={id:number;orderId:number|null;topic:string;message:string;createdAt:number;status:string;reply:string};
type Payment={status:string;refundStatus:string|null;amountPaise:number;updatedAt:number};
type Document={orderId:number;restaurantName:string;placedAt:number;deliveredAt:number|null;status:string;reason:string;items:{name:string;quantity:number;unitPrice:number;options:string[]}[];bill:Bill;paymentMethod:string;payment:Payment|null};
type PrivacyRequest={id:number;ticketId:number;status:'pending'|'withdrawn';createdAt:number;ticketStatus:string;reply:string;withdrawnAt:number|null};
type SecurityState={email:string;name:string;verifiedPhone:string|null;activeSessions:number;deletionRequest:PrivacyRequest|null};

function useRecord<T>(path:string){
 const [record,setRecord]=useState<T|null>(null),[error,setError]=useState(''),[loading,setLoading]=useState(true);
 const generation=useRef(0);
 const refresh=useCallback(async()=>{
  const n=++generation.current;setLoading(true);setError('');
  try{const v=await connected.request<T>(path);if(n===generation.current)setRecord(v);}
  catch(e){if(n===generation.current)setError(errorText(e));}
  finally{if(n===generation.current)setLoading(false);}
 },[path]);
 useEffect(()=>{setRecord(null);void refresh();return()=>{generation.current++;};},[refresh]);
 return {record,error,loading,refresh};
}
function LoadState({loading,error,retry}:{loading:boolean;error:string;retry:()=>void}){
 return <>{loading&&<p className="m" role="status">Loading…</p>}{error&&<div role="alert" className="sc-feature-error">{error} <button className="btn alt sm" type="button" onClick={retry}>Retry</button></div>}</>;
}
const paymentLabel=(d:Document)=>{
 if(d.paymentMethod==='cod')return d.status==='delivered'?'Cash on delivery recorded':d.status==='cancelled'||d.status==='rejected'?'COD order closed · no online refund':'Pay on delivery';
 if(!d.payment)return 'Online payment record unavailable · contact support';
 const labels:Record<string,string>={completed:'Payment captured',refund_required:'Refund awaiting review',refund_submitting:'Refund submission in progress',refund_pending:'Refund pending with provider',refund_review:'Refund requires review',refunded:'Provider reports refund processed',captured_review:'Captured payment requires review',pending:'Payment confirmation pending'};
 return labels[d.payment.status]??('Payment status: '+d.payment.status.replace(/_/g,' '));
};
function amountRows(d:Document):[string,number][] {
 const b=d.bill;return [['Food subtotal',b.items],['Delivery',b.deliveryWaived?0:b.delivery],['Platform fee',b.platform],['Packaging',b.packaging],['Taxes',b.gst],['Discount',-b.discount],['Tip',b.tip],['Donation',b.donation],['Order total',b.total]];
}
function receiptText(d:Document){
 return ['SwadConnect · Order summary (not a tax invoice)',`Order #${d.orderId} · ${d.restaurantName}`,date(d.placedAt),'Order status: '+d.status,'Payment: '+paymentLabel(d),'',
 ...d.items.map(l=>`${l.quantity} × ${l.name}${l.options.length?' ('+l.options.join(', ')+')':''}: ${inr(l.unitPrice*l.quantity)}`),'',
 ...amountRows(d).map(([label,amount])=>label+': '+inr(amount))].join('\n');
}
function downloadReceipt(d:Document){
 const url=URL.createObjectURL(new Blob([receiptText(d)],{type:'text/plain;charset=utf-8'}));
 const a=document.createElement('a');a.href=url;a.download=`SwadConnect-order-${d.orderId}.txt`;document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),30000);
}
export function OrderDocument({orderId,onClose}:{orderId:number;onClose:()=>void}){
 const {record:d,error,loading,refresh}=useRecord<Document>(ROOT+'/orders/'+orderId);
 const [copyStatus,setCopyStatus]=useState('');
 return <Modal title={`Order summary #${orderId}`} closeLabel="Close" onClose={onClose}>
  <LoadState loading={loading} error={error} retry={()=>void refresh()}/>
  {d&&<div className="customer-op-stack">
    <div><strong>{d.restaurantName}</strong><p className="m">{date(d.placedAt)} · {d.status}</p>{d.deliveredAt&&<p className="m">Delivered {date(d.deliveredAt)}</p>}</div>
    <div className="customer-op-block"><b>Payment &amp; refund status</b><p>{paymentLabel(d)}</p>{d.payment&&<p className="m">Last payment update {date(d.payment.updatedAt)}</p>}{d.reason&&<p className="m">Cancellation reason: {d.reason}</p>}<Link to={'/help?order='+orderId+'&topic='+encodeURIComponent('Payment or refund')} onClick={onClose}>Get payment help</Link></div>
    <div>{d.items.map((l,i)=><div className="billrow" key={i}><span>{l.quantity} × {l.name}{l.options.length>0&&<small className="m"> · {l.options.join(', ')}</small>}</span><b>{inr(l.unitPrice*l.quantity)}</b></div>)}</div>
    <div>{amountRows(d).map(([name,value])=><div className={'billrow'+(name==='Order total'?' total':'')} key={name}><span>{name}</span><span>{inr(value)}</span></div>)}</div>
    <p className="m">This document is an order summary, not a GST tax invoice or proof of a bank refund.</p>
    <div className="seg"><button className="btn" onClick={()=>downloadReceipt(d)}>Download summary</button><button className="btn alt" onClick={async()=>{try{await navigator.clipboard.writeText(receiptText(d));setCopyStatus('Summary copied');}catch{setCopyStatus('Copy unavailable on this device. The summary is visible above.');}}}>Copy summary</button><button className="btn alt" onClick={()=>void refresh()}>Refresh status</button></div>{copyStatus&&<p role="status" className="m">{copyStatus}</p>}
  </div>}
 </Modal>;
}
export function OrderCancellation({orderId,onClose}:{orderId:number;onClose:()=>void}){
 const [reason,setReason]=useState(reasons[0]),[details,setDetails]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState<Document|null>(null);
 async function cancel(){setError('');setBusy(true);try{const d=await connected.request<Document>(ROOT+'/orders/'+orderId+'/cancel',{reason,details});setDone(d);await connected.refresh(true).catch(()=>{});}catch(e){setError(errorText(e));}finally{setBusy(false);}}
 return <Modal title={done?'Order cancelled':'Cancel order?'} closeLabel={done?'Close':'Keep order'} onClose={()=>{if(!busy)onClose();}}>
 {done?<div className="customer-op-stack"><p role="status">Order #{orderId} has been cancelled.</p><b>{paymentLabel(done)}</b><p className="m">If an online payment was collected, follow its provider status in your order summary. Refunds are not instant or guaranteed by cancellation alone.</p><button className="btn" onClick={onClose}>Done</button></div>:<form className="form customer-op-stack" onSubmit={e=>{e.preventDefault();void cancel();}}>
  <p>Cancellation is available before the restaurant accepts the order. After acceptance, contact support.</p>
  <label className="lab">Reason<select aria-label="Cancellation reason" value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}>{reasons.map(r=><option key={r}>{r}</option>)}</select></label>
  <label className="lab">Additional details (optional)<textarea value={details} onChange={e=>setDetails(e.target.value)} maxLength={200} rows={3} disabled={busy}/></label>
  {error&&<p role="alert" className="sc-feature-error">{error} <Link to={'/help?order='+orderId+'&topic='+encodeURIComponent('Cancellation help')} onClick={onClose}>Contact support</Link></p>}
  <button className="btn bad" disabled={busy} type="submit">{busy?'Cancelling…':'Confirm cancellation'}</button>
 </form>}
 </Modal>;
}
export function CustomerSupport(){
 const [params]=useSearchParams();
 const presetOrder=/^[1-9][0-9]{0,14}$/.test(params.get('order')??'')?params.get('order')!:'';
 const presetTopic=issueTopics.find(t=>t===params.get('topic'))??issueTopics[0];
 const [orderId,setOrderId]=useState(presetOrder),[topic,setTopic]=useState<string>(presetTopic),[msg,setMsg]=useState(''),[filter,setFilter]=useState('all'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[saved,setSaved]=useState<number|null>(null);
 const request=useRef<{body:string;key:string}|null>(null);
 const tickets=useServerPage<Ticket>(connected,ROOT+'/tickets',{status:filter==='all'?undefined:filter,limit:15});
 const orders=useServerPage<CustomerOrder>(connected,'/customer/orders/page',{limit:15});
 useEffect(()=>{setOrderId(presetOrder);setTopic(presetTopic);},[presetOrder,presetTopic]);
 async function submit(){
  if(msg.trim().length<3){setError('Describe the issue in at least three characters.');return;}
  if(orderId&&(!/^\d+$/.test(orderId)||!Number.isSafeInteger(Number(orderId))||Number(orderId)<1)){setError('Enter a valid order number.');return;}
  const body={order_id:orderId?Number(orderId):null,topic,message:msg.trim()};const normalized=JSON.stringify(body);
  if(request.current?.body!==normalized)request.current={body:normalized,key:makeKey()};
  setBusy(true);setError('');setSaved(null);
  try{const result=await connected.request<Ticket>(ROOT+'/tickets',{...body,request_key:request.current!.key});setSaved(result.id);setMsg('');request.current=null;setFilter('all');tickets.controls.retry();}
  catch(e){setError(errorText(e));}finally{setBusy(false);}
 }
 return <div className="customer-op-stack">
  <section className="card">
   <SectionHeading title="Contact support" icon="chat" description="Create an order-related or account support ticket."/>
   <form className="customer-op-stack" onSubmit={e=>{e.preventDefault();void submit();}}>
    <label className="lab">Recent orders<select value={orders.items.some(o=>String(o.id)===orderId)?orderId:''} onChange={e=>setOrderId(e.target.value)} disabled={busy}><option value="">Choose an order (optional)</option>{orders.items.map(o=><option key={o.id} value={o.id}>#{o.id} · {o.restaurantName}</option>)}</select></label>
    <label className="lab">Order ID (optional, including older orders)<input value={orderId} onChange={e=>setOrderId(e.target.value)} inputMode="numeric" placeholder="e.g. 7001" maxLength={16} disabled={busy}/></label>
    <label className="lab">Topic<select value={topic} onChange={e=>setTopic(e.target.value)} disabled={busy}>{issueTopics.map(t=><option key={t}>{t}</option>)}</select></label>
    <label className="lab">Describe the issue<textarea value={msg} onChange={e=>setMsg(e.target.value)} rows={4} required minLength={3} maxLength={3000} disabled={busy}/></label>
    <p className="m">Do not share passwords, delivery codes, card details or UPI PINs.</p>
    {error&&<p role="alert" className="sc-feature-error">{error}</p>}
    {saved&&<p role="status" className="support-status">Ticket #{saved} submitted. Check its status below.</p>}
    <button type="submit" className="btn" disabled={busy}>{busy?'Submitting…':'Submit support request'}</button>
   </form>
  </section>
  <section className="card">
   <SectionHeading title="Your support tickets" icon="help" actions={<button className="btn alt sm" onClick={tickets.controls.retry}>Refresh</button>}/>
   <label className="lab">Filter status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All tickets</option><option value="open">Open</option><option value="resolved">Resolved</option></select></label>
   {!tickets.items.length&&!tickets.controls.loading&&!tickets.controls.error&&<p className="m">No support tickets in this category.</p>}
   {tickets.items.map(t=><article className="customer-op-block" key={t.id}><div className="head"><b>#{t.id} · {t.topic}</b><Badge tone={t.status==='resolved'?'ok':undefined}>{t.status}</Badge></div><p className="m">{date(t.createdAt)} {t.orderId&&<Link to={'/orders/'+t.orderId}>· Order #{t.orderId}</Link>}</p><p className="customer-op-message">{t.message}</p><b>Support response</b><p className="customer-op-message m">{t.reply||'Awaiting a response from support.'}</p></article>)}
   <ServerPageControls page={tickets.controls} count={tickets.items.length} noun="tickets"/>
  </section>
 </div>;
}
export function CustomerReceipts({refunds=false}:{refunds?:boolean}){
 const orders=useServerPage<CustomerOrder>(connected,'/customer/orders/page',{limit:15});
 const [selected,setSelected]=useState<number|null>(null);
 return <section className="sc-feature-panel"><h2>{refunds?'Order and refund status':'Order summaries'}</h2><p className="m">{refunds?'Check provider-reported payment and refund status for an order. A refund is not promised until confirmed.':'View or download a summary of the originally recorded order totals.'}</p>
 {orders.items.map(o=><article className="customer-op-block" key={o.id}><div className="head"><strong>{o.restaurantName} · #{o.id}</strong><span>{inr(o.bill.total)}</span></div><p className="m">{date(o.placedAt)} · {o.serverStatus??'Order'}</p><button className="btn alt sm" onClick={()=>setSelected(o.id)}>{refunds?'Payment & refund status':'View summary'}</button>{refunds&&<Link className="btn alt sm" to={'/help?order='+o.id+'&topic='+encodeURIComponent('Payment or refund')}> Get help</Link>}</article>)}
 <ServerPageControls page={orders.controls} count={orders.items.length} noun="orders"/>
 {selected!==null&&<OrderDocument key={selected} orderId={selected} onClose={()=>setSelected(null)}/>}
 </section>;
}
type SecurityAction='password'|'sessions'|'deletion'|'withdraw';
export function CustomerSecurity(){
 const {record:a,error,loading,refresh}=useRecord<SecurityState>(ROOT+'/account');
 const [action,setAction]=useState<SecurityAction|null>(null),[password,setPassword]=useState(''),[next,setNext]=useState(''),[confirm,setConfirm]=useState(''),[busy,setBusy]=useState(false),[failure,setFailure]=useState(''),[message,setMessage]=useState(''),[phone,setPhone]=useState(false),[ack,setAck]=useState(false);
 function open(v:SecurityAction){setPassword('');setNext('');setConfirm('');setAck(false);setFailure('');setMessage('');setAction(v);}
 async function apply(){
  if(!action||busy)return;
  if(action==='password'&&next!==confirm){setFailure('New passwords do not match.');return;}
  if(action==='deletion'&&!ack)return;
  setBusy(true);setFailure('');
  try{
   if(action==='password'){await connected.request(ROOT+'/account/password',{current_password:password,new_password:next});connected.clear();return;}
   const path=action==='sessions'?'/account/sign-out-other-sessions':action==='deletion'?'/account/deletion-request':'/account/deletion-request/withdraw';
   await connected.request(ROOT+path,{password});setPassword('');setAction(null);setMessage(action==='sessions'?'Other sessions signed out.':action==='deletion'?'Deletion request submitted for account review. Your account is not deleted yet.':'Deletion request withdrawn.');await refresh();
  }catch(e){setFailure(errorText(e));}finally{setBusy(false);}
 }
 const request=a?.deletionRequest;
 return <div className="customer-op-stack">
 <LoadState loading={loading} error={error} retry={()=>void refresh()}/>
 {message&&<p role="status" className="support-status">{message}</p>}
 {a&&<>
 <section className="sc-feature-panel"><h2>Sign-in &amp; security</h2><p>{a.email}</p><p className="m">Verified mobile: {a.verifiedPhone??'Not verified'}</p><div className="seg"><button className="btn alt" onClick={()=>setPhone(true)}>Verify mobile</button><button className="btn alt" onClick={()=>open('password')}>Change password</button></div><p>{a.activeSessions} active session{a.activeSessions===1?'':'s'}</p><button className="btn alt" onClick={()=>open('sessions')}>Sign out other sessions</button></section>
 <section className="sc-feature-panel"><h2>Account deletion</h2><p className="m">Request account and personal data deletion. Support must review active orders, payments and required record retention. Submitting a request does not immediately delete your account.</p>
 {request&&<div className="customer-op-block"><b>Request #{request.id} · {request.status==='pending'?'Awaiting privacy review':'Withdrawn'}</b><p className="m">Support ticket #{request.ticketId} · {date(request.createdAt)}</p>{request.reply&&<p className="customer-op-message">{request.reply}</p>}<Link to="/help">View support response</Link></div>}
 {request?.status==='pending'?<button className="btn alt" disabled={request.ticketStatus!=='open'} onClick={()=>open('withdraw')}>Withdraw request</button>:<button className="btn bad" onClick={()=>open('deletion')}>Request account deletion</button>}</section>
 </>}
 {phone&&<Modal title="Verify your mobile" onClose={()=>{setPhone(false);void refresh();}} closeLabel="Close"><PhoneVerification client={connected} purpose="enroll" onDone={()=>{setPhone(false);void refresh();}}/></Modal>}
 {action&&<Modal title={action==='password'?'Change password':action==='sessions'?'Sign out other sessions':action==='deletion'?'Request account deletion':'Withdraw deletion request'} onClose={()=>{if(!busy)setAction(null);}} closeLabel="Cancel">
 <form className="customer-op-stack" onSubmit={e=>{e.preventDefault();void apply();}}>
 {action==='password'&&<p className="m">Changing your password signs you out on all devices. Sign in again with the new password.</p>}
 {action==='sessions'&&<p className="m">This device stays signed in. All other current sessions are revoked.</p>}
 <label className="lab">Current password<input type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} required maxLength={128} disabled={busy}/></label>
 {action==='password'&&<><label className="lab">New password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={next} onChange={e=>setNext(e.target.value)} required disabled={busy}/></label><label className="lab">Confirm new password<input type="password" autoComplete="new-password" minLength={8} maxLength={128} value={confirm} onChange={e=>setConfirm(e.target.value)} required disabled={busy}/></label></>}
 {action==='deletion'&&<label className="customer-op-check"><input type="checkbox" checked={ack} onChange={e=>setAck(e.target.checked)} required disabled={busy}/> I understand that this is a deletion request for review, not immediate account deletion.</label>}
 {failure&&<p role="alert" className="sc-feature-error">{failure}</p>}
 <button type="submit" className={'btn'+(action==='deletion'?' bad':'')} disabled={busy||(action==='deletion'&&!ack)}>{busy?'Processing…':'Confirm'}</button>
 </form></Modal>}
 </div>;
}
