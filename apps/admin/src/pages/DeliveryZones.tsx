import {useState} from 'react';
import {Badge,ServerPageControls,useServerPage} from '@swad/ui';
import {inr} from '@swad/shared';
import {connected} from '../services/connected';
type Zone={id:number;city:string;area:string;enabled:boolean;radius:number;minimum:number};
const initial={city:'',area:'',enabled:true,radius_km:'5',minimum:'0'};
export function DeliveryZones(){
 const page=useServerPage<Zone>(connected,'/admin/delivery-zones/page');
 const [form,setForm]=useState(initial);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [feedback,setFeedback]=useState('');
 async function save(){setBusy(true);setError('');setFeedback('');try{await connected.request('/admin/delivery-zones',{...form,radius_km:Number(form.radius_km),minimum:Number(form.minimum)});setFeedback('Zone saved. Checkout uses the updated rules.');setForm(initial);page.controls.retry();}catch(e){setError(e instanceof Error?e.message:'Unable to save the zone');}finally{setBusy(false);}}
 return <section className="sc-feature-panel"><h2>City & locality service rules</h2><p className="m">Rules are scoped by city and locality. The stricter restaurant-origin or customer-destination radius and minimum apply; existing global radius and closed-area settings still apply. Distances are straight-line estimates, not road routes.</p>
   <form onSubmit={e=>{e.preventDefault();void save();}}><div className="sc-feature-form">
     <label className="sc-feature-field">City<input required maxLength={100} value={form.city} onChange={e=>setForm({...form,city:e.target.value})}/></label>
     <label className="sc-feature-field">Locality<input required maxLength={100} value={form.area} onChange={e=>setForm({...form,area:e.target.value})}/></label>
     <label className="sc-feature-field">Maximum distance (km)<input required type="number" min=".1" max="100" step=".1" value={form.radius_km} onChange={e=>setForm({...form,radius_km:e.target.value})}/></label>
     <label className="sc-feature-field">Minimum subtotal (₹)<input required type="number" min="0" max="100000" step=".01" value={form.minimum} onChange={e=>setForm({...form,minimum:e.target.value})}/></label>
     <label className="sc-feature-checkbox"><input type="checkbox" checked={form.enabled} onChange={e=>setForm({...form,enabled:e.target.checked})}/><span>Allow orders in this locality</span></label>
   </div><div className="sc-feature-actions"><button className="btn" disabled={busy}>Save zone</button><button type="button" className="btn alt" disabled={busy} onClick={()=>setForm(initial)}>Reset</button></div></form>
   {error&&<p role="alert" className="sc-feature-error">{error}</p>}{feedback&&<p role="status" className="sc-feature-notice">{feedback}</p>}
   <h3>Configured zones</h3>{page.items.map(z=><article key={z.id} className="card" style={{padding:'.8rem',marginBottom:'.5rem'}}><div className="sc-feature-actions" style={{justifyContent:'space-between'}}><b>{z.area}, {z.city}</b><Badge tone={z.enabled?'ok':'bad'}>{z.enabled?'Open':'Closed'}</Badge></div><p className="m">{z.radius} km · Minimum {inr(z.minimum)}</p><button className="btn alt sm" onClick={()=>{setForm({city:z.city,area:z.area,enabled:z.enabled,radius_km:String(z.radius),minimum:String(z.minimum)});setFeedback('Editing selected city and locality. Save to apply changes.');}}>Edit zone</button></article>)}
   {!page.items.length&&!page.controls.loading&&<p className="m">No custom zones. Existing global serviceability rules remain active.</p>}
   <ServerPageControls page={page.controls} noun="zones" count={page.items.length}/>
 </section>;
}
