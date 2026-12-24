import {useRef,useState} from 'react';
import type {ConnectedClient} from '@swad/shared';
import {inr} from '@swad/shared';
import {useServerPage} from '../hooks/useServerPage';
import {ServerPageControls} from './ServerPageControls';
import {Badge} from './Badge';

type Receipt={id:number;riderId:number;riderName?:string;amount:number;reference:string;status:string;createdAt:number;note?:string};
const message=(e:unknown)=>e instanceof Error?e.message:'Could not complete the request';
export function CashReconciliation({client,balance}:{client:ConnectedClient;balance?:number}){
 const admin=client.role==='admin';
 const [status,setStatus]=useState(admin?'pending':'');
 const page=useServerPage<Receipt>(client,'/'+client.role+'/cash-deposits/page',{status:status||undefined});
 const [amount,setAmount]=useState('');const [reference,setReference]=useState('');
 const [review,setReview]=useState<Receipt|null>(null);const [note,setNote]=useState('');const [verified,setVerified]=useState(false);
 const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [feedback,setFeedback]=useState('');
 const nonce=useRef({fingerprint:'',key:''});
 async function run(fn:()=>Promise<void>){if(busy)return;setBusy(true);setError('');setFeedback('');try{await fn();page.controls.retry();void client.refresh(true).catch(()=>{});}catch(e){setError(message(e));}finally{setBusy(false);}}
 async function submit(){const data={amount:Number(amount),reference:reference.trim()};const fp=JSON.stringify(data);
   if(fp!==nonce.current.fingerprint)nonce.current={fingerprint:fp,key:globalThis.crypto?.randomUUID?.()??Date.now().toString(36)+Math.random().toString(36)};
   await client.request('/rider/cash-deposits',{...data,request_key:nonce.current.key});nonce.current={fingerprint:'',key:''};setAmount('');setReference('');setFeedback('Receipt submitted for review. Your recorded cash balance has not changed.');}
 async function decide(decision:'confirmed'|'rejected'){if(!review)return;await client.request('/admin/cash-deposits/'+review.id+'/review',{decision,note:note.trim(),verified});setReview(null);setFeedback(decision==='confirmed'?'Receipt verified and cash balance updated.':'Receipt rejected; cash balance unchanged.');}
 return <section className="sc-feature-panel" style={{minWidth:0}}>
   <div className="sc-feature-section-head"><div><h2>{admin?'COD reconciliation':'Cash deposit receipts'}</h2><p>{admin?'Verify physical collection or a trusted external receipt before confirming. This screen records reconciliation; no bank transfer is initiated.':'Record a receipt from an authorized collection centre. A verified administrator must confirm it; submitting this form does not move money.'}</p></div></div>
   {!admin&&<form onSubmit={e=>{e.preventDefault();void run(submit);}}>
     <div className="sc-feature-metrics"><div className="sc-feature-panel"><span>Recorded outstanding COD</span><strong>{inr(balance??0)}</strong></div></div>
     <div className="sc-feature-form"><label className="sc-feature-field">Amount received (₹)<input required type="number" min=".01" max={Math.min(balance??0,100000)} step=".01" value={amount} onChange={e=>setAmount(e.target.value)}/></label><label className="sc-feature-field">Collection receipt reference<input required minLength={3} maxLength={120} value={reference} onChange={e=>setReference(e.target.value)} placeholder="Receipt reference — no bank credentials"/></label></div>
     <button className="btn" disabled={busy||!Number(amount)||Number(amount)>(balance??0)||reference.trim().length<3}>Submit receipt</button>
   </form>}
   {error&&<p role="alert" className="sc-feature-error">{error}</p>}{feedback&&<p role="status" className="sc-feature-notice">{feedback}</p>}
   <label className="sc-feature-field">Receipt status<select value={status} onChange={e=>setStatus(e.target.value)}><option value="">All receipts</option><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="rejected">Rejected</option><option value="cancelled">Cancelled</option></select></label>
   {page.items.map(x=><article key={x.id} className="card" style={{padding:'.85rem',marginBottom:'.5rem'}}>
     <div className="sc-feature-actions" style={{justifyContent:'space-between'}}><strong>Receipt #{x.id} · {inr(x.amount)}</strong><Badge tone={x.status==='confirmed'?'ok':x.status==='rejected'?'bad':'mute'}>{x.status}</Badge></div>
     {admin&&<p>{x.riderName??'Rider'} · #{x.riderId}</p>}
     <p className="m" style={{overflowWrap:'anywhere'}}>Reference: {x.reference} · {new Date(x.createdAt).toLocaleString('en-IN')}</p>{x.note&&<p className="m">{x.note}</p>}
     {x.status==='pending'&&(admin?<button className="btn alt sm" disabled={busy} onClick={()=>{setReview(x);setNote('');setVerified(false);setError('');}}>Review receipt</button>:<button className="btn alt sm" disabled={busy} onClick={()=>void run(async()=>{await client.request('/rider/cash-deposits/'+x.id+'/cancel',{});setFeedback('Receipt cancelled.');})}>Cancel receipt</button>)}
   </article>)}
   {!page.items.length&&!page.controls.loading&&<p className="m">No receipts for this filter.</p>}
   <ServerPageControls page={page.controls} count={page.items.length} noun="receipts"/>
   {review&&<section className="sc-feature-panel" style={{border:'1px solid var(--line)',marginTop:'.6rem'}}>
     <h3>Review receipt #{review.id} · {inr(review.amount)}</h3><p className="m">Confirm only after independently checking that the funds were collected. Once confirmed, the outstanding COD balance is reduced by this amount.</p>
     <label className="sc-feature-field">Review note<textarea required minLength={5} maxLength={300} value={note} onChange={e=>setNote(e.target.value)} rows={2}/></label>
     <label className="sc-feature-checkbox"><input type="checkbox" checked={verified} onChange={e=>setVerified(e.target.checked)}/><span>I independently verified receipt of funds.</span></label>
     <div className="sc-feature-actions"><button className="btn" disabled={busy||!verified||note.trim().length<5} onClick={()=>void run(()=>decide('confirmed'))}>Confirm receipt</button><button className="btn bad" disabled={busy||note.trim().length<5} onClick={()=>void run(()=>decide('rejected'))}>Reject receipt</button><button className="btn alt" disabled={busy} onClick={()=>setReview(null)}>Close</button></div>
   </section>}
 </section>;
}
