import { useEffect, useState } from 'react';
import type { ConnectedClient } from '@swad/shared';
import { Modal } from './Modal';
export type WorkflowRecord={id:number;role:string;module:string;restaurantId?:number;status:string;values:Record<string,unknown>;createdAt:number;reviewedAt?:number;note:string};
export function FeatureHistory({client,module,version}:{client:ConnectedClient;module:string;version:number}){
 const [records,setRecords]=useState<WorkflowRecord[]>([]);const [error,setError]=useState('');const [rev,setRev]=useState(0);
 const scope=client.selectedRestaurant;
 useEffect(()=>{let active=true;client.request<WorkflowRecord[]>('/'+client.role+'/features/requests?module='+encodeURIComponent(module)+(scope?'&restaurant_id='+scope:'')).then(r=>{if(active){setRecords(r);setError('');}}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[client,module,version,scope,rev]);
 return <section className="sc-feature-panel"><div className="sc-feature-section-head"><h2>Saved activity</h2><button className="btn alt sm" onClick={()=>setRev(v=>v+1)}>Refresh</button></div>{error&&<p role="alert" className="sc-feature-error">{error}</p>}{records.length?records.map(r=><article key={r.id} className="sc-feature-panel"><div className="head"><b>#{r.id} · {r.status}</b><small>{new Date(r.createdAt).toLocaleString()}</small></div><p>{r.note}</p></article>):<p className="m">No saved activity yet.</p>}</section>;
}
export function WorkflowReview({client}:{client:ConnectedClient}){
 const [records,setRecords]=useState<WorkflowRecord[]>([]);const [error,setError]=useState('');const [selected,setSelected]=useState<WorkflowRecord|null>(null);const [decision,setDecision]=useState<'reviewed'|'rejected'>('reviewed');const [note,setNote]=useState('');const [busy,setBusy]=useState(false);const [filter,setFilter]=useState('submitted');
 async function refresh(){try{setRecords(await client.request<WorkflowRecord[]>('/admin/feature-review'));setError('');}catch(e){setError(e instanceof Error?e.message:'Unable to load request queue');}}
 useEffect(()=>{if(client.enabled)void refresh();},[client]);
 async function submit(){if(!selected||busy||note.trim().length<3)return;setBusy(true);setError('');try{await client.request('/admin/feature-review/'+selected.id,{decision,note:note.trim()});setSelected(null);await refresh();}catch(e){setError(e instanceof Error?e.message:'Unable to review');}finally{setBusy(false);}}
 if(!client.enabled)return <p className="sc-feature-notice">Connect to the backend to review submitted requests.</p>;
 return <section className="sc-feature-panel"><div className="head"><h2>Feature request queue</h2><button className="btn alt sm" onClick={()=>void refresh()}>Refresh</button></div><label className="sc-feature-field">Status<select value={filter} onChange={e=>setFilter(e.target.value)}><option value="submitted">Pending review</option><option value="reviewed">Reviewed</option><option value="rejected">Rejected</option><option value="all">All</option></select></label>{error&&<p role="alert" className="sc-feature-error">{error}</p>}
 {records.filter(r=>filter==='all'||r.status===filter).map(r=><article className="sc-feature-panel" key={r.id}><div className="head"><b>#{r.id} · {r.role} / {r.module}</b><span>{r.status}</span></div><p>{r.note}</p><button className="btn alt" onClick={()=>{setSelected(r);setDecision('reviewed');setNote('');}}>View details</button></article>)}
 {!records.some(r=>filter==='all'||r.status===filter)&&<p className="m">No matching requests.</p>}
 {selected&&<Modal title={'Request #'+selected.id} closeLabel="Close" onClose={()=>{if(!busy)setSelected(null);}} actions={selected.status==='submitted'?<button className="btn" disabled={busy||note.trim().length<3} onClick={()=>void submit()}>Record review</button>:undefined}>
 <dl className="sc-feature-summary">{Object.entries(selected.values).map(([k,v])=><div key={k}><dt>{k}</dt><dd>{String(v)}</dd></div>)}</dl><p className="m">Review records a decision only. It does not process refunds, create bookings, change access or activate providers.</p>{selected.status==='submitted'&&<div className="sc-feature-form"><label className="sc-feature-field">Decision<select value={decision} onChange={e=>setDecision(e.target.value as typeof decision)}><option value="reviewed">Reviewed</option><option value="rejected">Rejected</option></select></label><label className="sc-feature-field">Review note<textarea value={note} onChange={e=>setNote(e.target.value)} maxLength={500}/></label></div>}{error&&<p role="alert">{error}</p>}
 </Modal>}</section>;
}
