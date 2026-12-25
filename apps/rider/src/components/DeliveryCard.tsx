import {RiderOrderTools} from '../pages/RiderOperations';
import {Link} from 'react-router-dom';
import { CONNECTED, connected } from '../services/connected';
import { useId, useState } from 'react';
import { Badge, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { FLOW, STATUS_LABEL } from '../data/constants';
import { activeDelivery, useRider } from '../store/useRiderStore';
import type { Delivery } from '../types';
import { RiderIcon } from './RiderIcon';

const mapsLink = (dest: string) => `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
const steps = ['Accepted', 'Restaurant', 'Pickup', 'Customer', 'Delivered'];

export function DeliveryCard({ o }: { o: Delivery }) {
  const s=useRider();
  const toast=useToast();
  const id=useId();
  const [code,setCode]=useState('');
  const [codeError,setCodeError]=useState('');
  const [actionError,setActionError]=useState(''),[busy,setBusy]=useState(false),[tools,setTools]=useState(false);
  async function perform(action:string,args:unknown[],demo:()=>string,message:string){
    if(busy)return;setBusy(true);setActionError('');try{if(CONNECTED){await connected.command(action,args);toast(message);}else toast(demo());}catch(e){setActionError(e instanceof Error?e.message:'Delivery update failed');}finally{setBusy(false);}
  }
  const stage=FLOW.indexOf(o.st);
  const blocked=o.st==='req'&&!!activeDelivery(s);

  const confirm=async()=>{
    if(!/^\d{4}$/.test(code)){setCodeError('Enter the four-digit customer code.');return;}
    if(CONNECTED){if(busy)return;setBusy(true);setCodeError('');try{await connected.command('deliver',[o.id,code]);setCode('');toast('Delivery confirmed');}catch(e){setCodeError(e instanceof Error?e.message:'Delivery failed');void connected.refresh(true).catch(()=>{});}finally{setBusy(false);}return;}
    const result=s.deliver(o.id,code);
    if(useRider.getState().orders.find(x=>x.id===o.id)?.st==='done') toast(result);
    else setCodeError(result);
  };

  const actions={
    req: <><button className="btn go" disabled={blocked||busy} onClick={()=>void perform('accept',[o.id],()=>s.accept(o.id),'Delivery accepted')}><RiderIcon name="check"/> Accept</button><button className="btn bad" disabled={busy} onClick={()=>void perform('reject',[o.id],()=>s.reject(o.id),'Delivery declined')}>Reject</button></>,
    toRest: <><a className="btn alt" target="_blank" rel="noopener noreferrer" href={mapsLink(`${o.rest}, ${o.ra}`)} aria-label="Navigate to restaurant"><RiderIcon name="navigate"/> Navigate</a><button className="btn" disabled={busy} onClick={()=>void perform('step',[o.id,'atRest'],()=>s.step(o.id,'atRest'),'Arrival recorded')}>Reached restaurant</button></>,
    atRest: <><button className="btn" disabled={busy||(CONNECTED&&(o.kitchenReady===false||!!o.pickupRequired&&!o.pickupConfirmed))} onClick={()=>void perform('step',[o.id,'picked'],()=>s.step(o.id,'picked'),'Pickup confirmed')}><RiderIcon name="check"/> Picked up order</button>{CONNECTED&&o.pickupRequired&&<p className="m">{o.pickupConfirmed?'Kitchen has confirmed handover.':'Wait for the kitchen to confirm handover in the partner app.'}</p>}{CONNECTED&&o.kitchenReady===false&&<p className="m">Wait until the kitchen marks the order ready.</p>}</>,
    picked: <><a className="btn alt" target="_blank" rel="noopener noreferrer" href={mapsLink(`${o.ca}`)} aria-label="Navigate to customer"><RiderIcon name="navigate"/> Navigate</a><button className="btn" disabled={busy} onClick={()=>void perform('step',[o.id,'atCust'],()=>s.step(o.id,'atCust'),'Arrival recorded')}>Reached customer</button></>,
    atCust: <form className="handover-form" onSubmit={e=>{e.preventDefault();confirm();}}>
      <label htmlFor={`${id}-code`} className="lab">Customer code</label>
      <input id={`${id}-code`} inputMode="numeric" maxLength={4} autoComplete="off" placeholder="4-digit code" value={code}
        aria-invalid={!!codeError} aria-describedby={codeError?`${id}-error`:undefined}
        onChange={e=>{setCode(e.target.value.replace(/\D/g,''));setCodeError('');}}/>
      {codeError&&<p id={`${id}-error`} className="rider-field-error" role="alert">{codeError}</p>}
      {CONNECTED&&!!o.codeRetryAt&&o.codeRetryAt>Date.now()&&<p className="m">Code temporarily locked until {new Date(o.codeRetryAt).toLocaleTimeString('en-IN',{timeZone:'Asia/Kolkata'})} IST.</p>}
      <button className="btn go" disabled={busy||(CONNECTED&&!!o.codeRetryAt&&o.codeRetryAt>Date.now())} type="submit"><RiderIcon name="check"/> Confirm delivery</button>
      {!CONNECTED&&<p className="rider-demo-code m">Demo customer code: <strong>{o.otp}</strong></p>}
    </form>,
    done: null,rejected: null,
  }[o.st];

  return <article className={`rider-delivery-card${stage>=0?' rider-delivery-active':''}`} aria-label={`Order #${o.id}`}>
    <div className="delivery-card-top">
      <div className="delivery-id"><strong>#{o.id}</strong><Badge tone={o.st==='done'?'ok':o.st==='rejected'?'bad':o.st==='req'?'warn':'ok'}>{STATUS_LABEL[o.st]}</Badge></div>
      <div className="delivery-pay"><span>Delivery pay</span><strong>{inr(o.pay.t)}</strong></div>
    </div>
    {stage>=0&&<div className="delivery-progress" aria-label={`Step ${stage+1} of ${FLOW.length}: ${STATUS_LABEL[o.st]}`}>
      <div className="delivery-stage-line"><b>{STATUS_LABEL[o.st]}</b><span className="m">Step {stage+1} of {FLOW.length}</span></div>
      <div className="delivery-steps" aria-hidden="true">{FLOW.map((f,k)=><div key={f}>
        <span className={k<=stage?'complete':''}/><small>{steps[k]}</small>
      </div>)}</div>
    </div>}
    <div className="delivery-route">
      <div className="delivery-stop"><span className="stop-icon pickup"><RiderIcon name="store"/></span><div className="stop-info"><span className="lab">Pickup · {o.pk} km</span><b>{o.rest}</b><span className="m">{o.ra}</span></div></div>
      <div className="delivery-stop"><span className="stop-icon drop"><RiderIcon name="pin"/></span><div className="stop-info"><span className="lab">Drop · {o.dr} km</span><b>{o.cust}</b><span className="m">{o.ca}</span></div></div>
    </div>
    <div className={`delivery-payment${o.cod?' cash-payment':''}`}><RiderIcon name={o.cod?'wallet':'check'}/><span>{o.cod?<>Collect <b>{inr(o.amt)}</b> cash from customer</>:'Paid online · No cash to collect'}</span></div>
    <dl className="delivery-breakdown">
      <div><dt>Base</dt><dd>{inr(o.pay.b)}</dd></div><div><dt>Distance</dt><dd>{inr(o.pay.d)}</dd></div>
      {!!o.pay.p&&<div><dt>Peak</dt><dd>{inr(o.pay.p)}</dd></div>}
      {!!o.pay.tip&&<div><dt>Tip</dt><dd>{inr(o.pay.tip)}</dd></div>}
    </dl>
    {blocked&&<p className="m delivery-action-note">Finish the current delivery before accepting another request.</p>}
    {actionError&&<p role="alert" className="rider-field-error">{actionError}</p>}
    {actions&&<div className="delivery-actions">{actions}</div>}
    {CONNECTED&&stage>=0&&o.st!=='done'&&<div className="delivery-actions"><button className="btn alt" onClick={()=>setTools(true)}>Delivery assistance</button><Link className="btn alt" to={'/help?order='+o.id+'&topic='+encodeURIComponent(o.st==='atCust'?'Delivery code issue':'Order issue')}>Report issue</Link></div>}
    {tools&&<RiderOrderTools orderId={o.id} onClose={()=>setTools(false)}/>}
  </article>;
}
