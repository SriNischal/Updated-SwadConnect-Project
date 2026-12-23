import { CONNECTED, connected } from '../services/connected';
import { useState } from 'react';
import { Badge, Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { PREP_TIMES, REJECT_REASONS, STATUS_LABEL } from '../data/constants';
import { usePartner } from '../store/usePartnerStore';
import type { PartnerOrder } from '../types';
import { PartnerIcon } from './PartnerIcon';

const FLOW: PartnerOrder['st'][]=['placed','accepted','ready','picked','delivered'];
const LABELS=['New','Kitchen','Ready','On the way','Delivered'];

export function OrderRow({ o }: { o: PartnerOrder }) {
  const s=usePartner();const toast=useToast();
  const [modal,setModal]=useState<'accept'|'reject'|null>(null);
  const minsAgo=Math.max(0,Math.round((Date.now()-o.at)/60000));
  const move=(to:PartnerOrder['st'])=>toast(s.moveOrder(o.id,to));
  const stage=FLOW.indexOf(o.st);
  const actions={
    placed:<><button className="btn go" onClick={()=>setModal('accept')}><PartnerIcon name="check"/> Accept</button><button className="btn bad" onClick={()=>setModal('reject')}>Reject</button></>,
    accepted:<button className="btn" onClick={()=>move('ready')}><PartnerIcon name="check"/> Mark ready</button>,
    ready:CONNECTED?null:<button className="btn alt" onClick={()=>move('picked')}>Demo: rider picks up</button>,
    picked:CONNECTED?null:<button className="btn alt" onClick={()=>move('delivered')}>Demo: delivered</button>,
    delivered:null,rejected:null,cancelled:null
  }[o.st];
  return <article className={`partner-order-card order-${o.st}`} aria-label={`Order #${o.id}`}>
    <div className="partner-order-top">
      <div><strong>#{o.id} · {o.cust}</strong><div className="m"><PartnerIcon name="clock"/> {minsAgo} min ago</div></div>
      <Badge tone={o.st==='placed'?'warn':o.st==='rejected'||o.st==='cancelled'?'bad':'ok'}>{STATUS_LABEL[o.st]}</Badge>
    </div>
    <div className="partner-order-items"><div><span className="lab">Items</span><b>{o.items}</b></div><div className="partner-order-amount"><span className="lab">Order value</span><strong>{inr(o.sub)}</strong></div></div>
    {stage>=0&&<div className="partner-order-progress" aria-label={`Step ${stage+1} of ${FLOW.length}: ${STATUS_LABEL[o.st]}`}>
      <div className="partner-progress-label"><b>{STATUS_LABEL[o.st]}</b><span className="m">Step {stage+1} of {FLOW.length}</span></div>
      <div className="partner-stage-bars" aria-hidden="true">{FLOW.map((st,i)=><div key={st}><span className={i<=stage?'reached':''}/><small>{LABELS[i]}</small></div>)}</div>
    </div>}
    {!!o.eta&&<p className="partner-prep"><PartnerIcon name="clock"/> Prep time: <b>{o.eta} min</b></p>}
    {o.note&&<div className="partner-order-note"><b>Customer note</b><span>{o.note}</span></div>}
    {o.why&&<p className="m partner-reject-reason">Reason: {o.why}</p>}
    {actions&&<div className="partner-order-actions">{actions}</div>}
    {modal==='accept'&&<Modal title={`Accept order #${o.id}`} onClose={()=>setModal(null)}>
      <p className="m">Choose the preparation time. Delivery partners arrive based on this.</p>
      <div className="partner-prep-options">{PREP_TIMES.map(x=><button key={x} className="chip" onClick={()=>{s.acceptOrder(o.id,x);setModal(null);toast(`Accepted. Prep time ${x} min`);}}>{x} min</button>)}</div>
    </Modal>}
    {modal==='reject'&&<Modal title={`Reject order #${o.id}`} onClose={()=>setModal(null)}>
      <p className="m">{CONNECTED?"Choose a reason. The customer will see the rejection.":"Choose a reason. The customer refund is simulated in this demo."}</p>
      <div className="partner-option-list">{REJECT_REASONS.map(r=><button key={r} className="btn alt" onClick={()=>{s.rejectOrder(o.id,r);setModal(null);toast(CONNECTED?'Order rejection submitted':'Order rejected. Customer refunded.');}}>{r}</button>)}</div>
    </Modal>}
  </article>;
}
