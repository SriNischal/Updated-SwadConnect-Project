import { useState } from 'react';
import { Badge,Empty,Modal,Switch,useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { usePartner } from '../store/usePartnerStore';
import { ListCard,PageHead } from '../components/SimpleList';
import { PartnerIcon } from '../components/PartnerIcon';
import type { AdCampaign } from '../types';
export default function Ads(){
  const s=usePartner();const toast=useToast();const [open,setOpen]=useState(false);const [f,setF]=useState({t:'',b:200,d:7});const [remove,setRemove]=useState<AdCampaign|null>(null);
  return <>
    <PageHead title="Ads" description={`${s.ads.filter(a=>a.on).length} running · ${s.ads.length} total campaigns`} action={<button className="btn" disabled={!s.dishes.length} onClick={()=>{setF({t:s.dishes[0]?.n??'',b:200,d:7});setOpen(true);}}><PartnerIcon name="plus"/> Start campaign</button>}/>
    {s.ads.length?<div className="partner-record-grid">{s.ads.map(a=><ListCard key={a.id} icon="ads" actions={<><div className="partner-switch-row"><span>{a.on?'Running':'Paused'}</span><Switch checked={a.on} label={`Campaign running: ${a.t}`} onChange={()=>s.toggleAd(a.id)}/></div><button className="btn bad" aria-label={`Delete campaign ${a.t}`} onClick={()=>setRemove(a)}><PartnerIcon name="trash"/> Delete</button></>}>
      <div className="partner-record-title"><b>{a.t}</b><Badge tone={a.on?'ok':'warn'}>{a.on?'Running':'Paused'}</Badge></div><strong className="partner-promo-value">{inr(a.b)} <small>/ day</small></strong><p className="m">{a.d} days · up to {inr(a.b*a.d)} in total</p>
    </ListCard>)}</div>:<Empty>{s.dishes.length?'No campaigns yet. Start one to promote your bestseller.':'Add a dish to your menu before starting a campaign.'}</Empty>}
    {open&&<Modal title="Start ad campaign" onClose={()=>setOpen(false)} actions={<button className="btn" onClick={()=>{s.addAd({t:f.t,b:f.b||0,d:f.d||1});setOpen(false);toast('Campaign started');}}>Start campaign</button>}>
      <div className="form">
        <div className="f"><label className="lab" htmlFor="a_t">Dish to promote</label><select id="a_t" value={f.t} onChange={e=>setF({...f,t:e.target.value})}>{s.dishes.map(x=><option key={x.id}>{x.n}</option>)}</select></div>
        <div className="f h6"><label className="lab" htmlFor="a_b">Budget per day (₹)</label><input id="a_b" type="number" min={50} value={f.b} onChange={e=>setF({...f,b:+e.target.value})}/></div>
        <div className="f h6"><label className="lab" htmlFor="a_d">Run for (days)</label><input id="a_d" type="number" min={1} max={30} value={f.d} onChange={e=>setF({...f,d:+e.target.value})}/></div>
      </div>
      <div className="partner-budget"><span>Total planned budget</span><strong>{inr((f.b||0)*(f.d||1))}</strong></div><p className="m">Demo campaign only. No payment or ad placement is made.</p>
    </Modal>}
    {remove&&<Modal title="Delete campaign?" onClose={()=>setRemove(null)} actions={<button className="btn bad" onClick={()=>{s.deleteAd(remove.id);setRemove(null);}}>Delete campaign</button>}><p>Remove the campaign for {remove.t}?</p></Modal>}
  </>;
}
