import { useEffect,useState } from 'react';
import type { ConnectedClient } from '@swad/shared';
import { inr } from '@swad/shared';
import { Modal } from './Modal';
export type PaymentRecord={id:string;status:string;amount:number;currency:string;gatewayOrderId:string|null;orderId:number|null;detail:string;createdAt:number;refundId:string|null;refundStatus:string|null};
export function PaymentLedger({client}:{client:ConnectedClient}){
 const admin=client.role==='admin';const [items,setItems]=useState<PaymentRecord[]>([]);const [error,setError]=useState('');const [busy,setBusy]=useState('');const [refund,setRefund]=useState<PaymentRecord|null>(null);const [reason,setReason]=useState('');
 async function refresh(){try{setItems(await client.request<PaymentRecord[]>('/'+client.role+'/payments'));setError('');}catch(e){setError(e instanceof Error?e.message:'Payment history unavailable');}}
 useEffect(()=>{if(client.enabled)void refresh();},[client]);
 async function reconcile(p:PaymentRecord){setBusy(p.id);setError('');try{await client.request('/customer/payments/'+p.id+'/reconcile',{});await client.refresh(true);await refresh();}catch(e){setError(e instanceof Error?e.message:'Unable to reconcile');}finally{setBusy('');}}
 async function sendRefund(){if(!refund||reason.trim().length<3)return;setBusy(refund.id);setError('');try{await client.request('/admin/payments/'+refund.id+'/refund',{reason:reason.trim()});setRefund(null);setReason('');await refresh();}catch(e){setError(e instanceof Error?e.message:'Refund requires review');await refresh().catch(()=>{});}finally{setBusy('');}}
 if(!client.enabled)return null;
 return <section className="sc-feature-panel"><div className="head"><h2>{admin?'Gateway payment ledger':'Online payment history'}</h2><button className="btn alt sm" onClick={()=>void refresh()}>Refresh</button></div><p className="m">Only provider-verified captures create orders. An uncertain payment or refund must be reconciled before paying again.</p>{error&&<p role="alert" className="sc-feature-error">{error}</p>}
 {items.length?items.map(p=><article className="sc-feature-panel" key={p.id}><div className="head"><strong>{inr(p.amount/100)}</strong><span className="tag">{p.status.replace(/_/g,' ')}</span></div><div className="m">Reference {p.id.slice(0,12)} · {new Date(p.createdAt).toLocaleString()}</div>{p.orderId&&<p>Order #{p.orderId}</p>}{p.detail&&<p>{p.detail}</p>}{p.refundStatus&&<p>Refund: {p.refundStatus}</p>}
 {!admin&&p.status==='pending'&&<button className="btn alt" disabled={!!busy} onClick={()=>void reconcile(p)}>Check payment status</button>}{admin&&['refund_required','captured_review'].includes(p.status)&&<button className="btn alt" disabled={!!busy} onClick={()=>{setRefund(p);setReason('');}}>Review full refund</button>}</article>):<p className="m">No online payment records.</p>}
 {refund&&<Modal title="Confirm full refund" closeLabel="Cancel" onClose={()=>{if(!busy)setRefund(null);}} actions={<button className="btn bad" disabled={!!busy||reason.trim().length<3} onClick={()=>void sendRefund()}>{busy?'Submitting…':'Request '+inr(refund.amount/100)+' refund'}</button>}><p>This sends an actual full refund request to the configured payment gateway for {inr(refund.amount/100)}. Review the order and payment first. A pending or uncertain request must not be submitted again.</p><label className="sc-feature-field">Reason<textarea value={reason} onChange={e=>setReason(e.target.value)} maxLength={300}/></label>{error&&<p role="alert">{error}</p>}</Modal>}
 </section>;
}
