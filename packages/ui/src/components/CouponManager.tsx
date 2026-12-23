import {useEffect,useState} from 'react';
import {inr,type ConnectedClient} from '@swad/shared';
type Coupon={code:string;label:string;kind:string;value:number;minimum:number;redemption_limit:number;starts:string;ends:string;audience:string;enabled:number};
export function CouponManager({client}:{client:ConnectedClient}){
 const [items,setItems]=useState<Coupon[]>([]),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function refresh(){try{setItems(await client.request<Coupon[]>('/admin/coupons'));setError('');}catch(e){setError(e instanceof Error?e.message:'Coupon list unavailable');}}
 useEffect(()=>{if(client.enabled)void refresh();},[client]);
 async function toggle(c:Coupon){setBusy(true);try{await client.request('/admin/coupons/'+encodeURIComponent(c.code),{enabled:!c.enabled});await refresh();}catch(e){setError(e instanceof Error?e.message:'Could not change coupon');}finally{setBusy(false);}}
 if(!client.enabled)return null;
 return <section className="sc-feature-panel"><div className="sc-feature-section-head"><div><h2>Checkout coupons</h2><p>Create below, then refresh to manage.</p></div><button className="btn alt" onClick={()=>void refresh()}>Refresh</button></div>{error&&<p role="alert" className="sc-feature-error">{error}</p>}
 {items.length?items.map(c=><article key={c.code} className="sc-feature-panel"><h3>{c.code} · {c.label}</h3><p>{c.kind==='Percentage'?c.value+'% off':c.kind==='Free delivery'?'Free delivery':inr(c.value)+' off'} · Minimum {inr(c.minimum/100)}</p><p>{c.starts} to {c.ends} · {c.audience} · Limit {c.redemption_limit}</p><button className="btn alt" disabled={busy} onClick={()=>void toggle(c)}>{c.enabled?'Disable':'Enable'}</button></article>):<p>No platform coupons created yet.</p>}</section>;
}
