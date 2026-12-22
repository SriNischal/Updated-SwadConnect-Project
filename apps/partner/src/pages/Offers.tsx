import { useState } from 'react';
import { Badge,Empty,Modal,Switch,useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { usePartner } from '../store/usePartnerStore';
import { ListCard,PageHead } from '../components/SimpleList';
import { PartnerIcon } from '../components/PartnerIcon';
import type { Offer } from '../types';

export default function Offers(){
  const s=usePartner();const toast=useToast();const [open,setOpen]=useState(false);
  const [f,setF]=useState({t:'',pct:20,min:499});const [error,setError]=useState('');const [remove,setRemove]=useState<Offer|null>(null);
  return <>
    <PageHead title="Offers" description={`${s.offers.filter(o=>o.on).length} live · ${s.offers.length} total offers`} action={<button className="btn" onClick={()=>{setError('');setOpen(true);}}><PartnerIcon name="plus"/> Create offer</button>}/>
    {s.offers.length?<div className="partner-record-grid">{s.offers.map(o=><ListCard key={o.id} icon="tag" actions={<><div className="partner-switch-row"><span>{o.on?'Live':'Paused'}</span><Switch checked={o.on} label={`Offer live: ${o.t}`} onChange={()=>s.toggleOffer(o.id)}/></div><button className="btn bad" onClick={()=>setRemove(o)} aria-label={`Delete offer ${o.t}`}><PartnerIcon name="trash"/> Delete</button></>}>
      <div className="partner-record-title"><b>{o.t}</b><Badge tone={o.on?'ok':'warn'}>{o.on?'Live':'Paused'}</Badge></div><strong className="partner-promo-value">{o.pct}% off</strong><p className="m">{o.min?`Minimum order ${inr(o.min)}`:'No minimum order'}</p>
    </ListCard>)}</div>:<Empty>No offers yet. Create your first restaurant discount.</Empty>}
    {open&&<Modal title="Create offer" onClose={()=>setOpen(false)} actions={<button className="btn" onClick={()=>{if(!f.t.trim()){setError('Name the offer');return;}s.addOffer({t:f.t.trim(),pct:Math.min(80,f.pct||0),min:f.min||0});setOpen(false);setF({t:'',pct:20,min:499});toast('Offer created');}}>Create offer</button>}>
      <div className="form">
        <div className="f"><label className="lab" htmlFor="o_t">Offer name</label><input id="o_t" placeholder="Weekend special" value={f.t} aria-invalid={!!error} aria-describedby={error?'offer-error':undefined} onChange={e=>{setF({...f,t:e.target.value});setError('');}}/>{error&&<p className="partner-field-error" id="offer-error" role="alert">{error}</p>}</div>
        <div className="f h6"><label className="lab" htmlFor="o_p">Discount (%)</label><input id="o_p" type="number" min={1} max={80} value={f.pct} onChange={e=>setF({...f,pct:+e.target.value})}/></div>
        <div className="f h6"><label className="lab" htmlFor="o_m">Minimum order (₹)</label><input id="o_m" type="number" min={0} value={f.min} onChange={e=>setF({...f,min:+e.target.value})}/></div>
      </div>
    </Modal>}
    {remove&&<Modal title="Delete offer?" onClose={()=>setRemove(null)} actions={<button className="btn bad" onClick={()=>{s.deleteOffer(remove.id);setRemove(null);}}>Delete offer</button>}><p>Remove {remove.t} from your offers?</p></Modal>}
  </>;
}
