import {CONNECTED,connected} from '../services/connected';
import {useServerPage,ServerPageControls} from '@swad/ui';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Badge, Empty, ChipTabs } from '@swad/ui';
import { inr, shortDateTime } from '@swad/shared';
import { STATUS_LABEL } from '../data/constants';
import { activeDelivery, useRider } from '../store/useRiderStore';
import { DeliveryCard } from '../components/DeliveryCard';
import { RiderHeading, RiderSection, RiderSearch } from '../components/RiderUI';
import { RiderIcon } from '../components/RiderIcon';

export default function Deliveries() {
  const s=useRider();
  const active=activeDelivery(s);
  const [status,setStatus]=useState<'all'|'done'|'rejected'>('all');
  const [query,setQuery]=useState('');
  const all=s.orders.filter(o=>o.st==='done'||o.st==='rejected').slice().reverse();
  const remote=useServerPage<typeof all[number]>(connected,"/rider/deliveries/page",{history:status,q:query.trim()||undefined});
  const total=CONNECTED?(remote.counts.all??0):all.length;
  const history=CONNECTED?remote.items:all.filter(o=>(status==='all'||o.st===status)&&`${o.id} ${o.rest} ${o.ra} ${o.ca}`.toLowerCase().includes(query.trim().toLowerCase().replace(/^#/,'').trim()));

  return <>
    <RiderHeading title="Deliveries" description="Manage your current delivery and review past orders."/>
    <section className="card rider-panel">
      <RiderSection title="In progress" icon="deliveries" actions={<Link className="link" to="/">View requests <RiderIcon name="chevron"/></Link>}/>
      {active?<DeliveryCard key={active.id} o={active}/>:<Empty>No delivery in progress.</Empty>}
    </section>
    <section className="card rider-panel">
      <RiderSection title="History" icon="clock"/>
      <div className="rider-list-toolbar">
        <div role="group" aria-label="Delivery history status"><ChipTabs value={status} onChange={setStatus} options={[
          {value:'all',label:'All',count:total},
          {value:'done',label:'Delivered',count:CONNECTED?(remote.counts.done??0):all.filter(o=>o.st==='done').length},
          {value:'rejected',label:'Declined / released',count:CONNECTED?(remote.counts.rejected??0):all.filter(o=>o.st==='rejected').length},
        ]}/></div>
        <RiderSearch label="Search deliveries" value={query} onChange={setQuery} placeholder="Order ID, restaurant or area"/>
      </div>
      <p className="rider-list-summary" role="status">{history.length} of {total} deliveries</p>
      {history.length?<div className="delivery-history">
        {history.map(o=><article className="history-item" key={o.id}>
          <div className="history-main"><span className="record-icon"><RiderIcon name={o.st==='done'?'check':'deliveries'}/></span><div><strong>#{o.id} · {o.rest}</strong><p className="m">{shortDateTime(o.at)}</p><p className="m">{(o.pk+o.dr).toFixed(1)} km · {o.ra} to {o.ca}</p>{CONNECTED&&(o.st==='done'||o.assignmentReleased)&&<Link to={'/help?order='+o.id}>Report an issue</Link>}</div></div>
          <div className="history-outcome"><Badge tone={o.st==='done'?'ok':'bad'}>{o.assignmentReleased?'Released':STATUS_LABEL[o.st]}</Badge><b>{o.st==='done'?inr(o.pay.t):'—'}</b></div>
        </article>)}
      </div>:<Empty>{remote.controls.loading?'Loading deliveries…':total?'No matching deliveries.':'No deliveries yet.'}</Empty>}
      <ServerPageControls page={remote.controls} count={history.length} noun="deliveries"/>
    </section>
  </>;
}
