import {CONNECTED,connected} from '../services/connected';
import type {PartnerOrder} from '../types';
import {useServerPage,ServerPageControls} from '@swad/ui';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ChipTabs, Empty } from '@swad/ui';
import { DAY } from '@swad/shared';
import { ORDER_TABS, type OrderTab } from '../data/constants';
import { usePartner } from '../store/usePartnerStore';
import { OrderRow } from '../components/OrderRow';
import { DemoControls } from '../components/DemoControls';
import { PartnerHeading, PartnerSearch, PartnerSection } from '../components/PartnerUI';

type DateFilter='all'|'today'|'week';
export default function Orders() {
  const s=usePartner();const [tab,setTab]=useState<OrderTab>('new');
  const [cust,setCust]=useState('');const [date,setDate]=useState<DateFilter>('all');const [query,setQuery]=useState('');
  const inTab=(k:OrderTab,st:string)=>k==='all'||ORDER_TABS.find(x=>x[0]===k)![2].includes(st as never);
  const inRange=(at:number)=>date==='all'||Date.now()-at<(date==='today'?DAY:7*DAY);
  const remote=useServerPage<PartnerOrder>(connected,"/partner/orders/page",{restaurant_id:connected.selectedRestaurant,group:tab==="all"?undefined:tab,q:query.trim()||undefined,customer:cust.trim()||undefined,period:date==="all"?undefined:date});
  const list=CONNECTED?remote.items:s.orders.filter(o=>inTab(tab,o.st)&&(!cust||o.cust===cust)&&inRange(o.at)&&`${o.id} ${o.cust} ${o.items}`.toLowerCase().includes(query.trim().toLowerCase().replace(/^#/,''))).slice().reverse();
  const customers=[...new Set(s.orders.map(o=>o.cust))];
  const tabs=ORDER_TABS.map(([k,l,statuses])=>({value:k,label:l,count:CONNECTED?(k==="all"?(remote.counts.all??0):statuses.reduce((n,st)=>n+(remote.counts[st]??0),0)):s.orders.filter(o=>inTab(k,o.st)).length}));
  return <>
    <PartnerHeading title="Orders" description="Accept new orders, manage preparation and track handovers.">{CONNECTED&&<><Link className="btn alt sm" to="/tools/scheduled-orders">Upcoming bookings</Link><Link className="btn alt sm" to="/tools/operations">Kitchen policy</Link></>}</PartnerHeading>
    <section className="card partner-panel partner-order-filter">
      <PartnerSection title="Order queue" icon="orders"/>
      <div className="partner-status-tabs"><ChipTabs value={tab} onChange={setTab} options={tabs}/></div>
      <label className="partner-status-select"><span className="lab">Order status</span><select aria-label="Order status" value={tab} onChange={e=>setTab(e.target.value as OrderTab)}>{tabs.map(x=><option key={x.value} value={x.value}>{x.label} ({x.count})</option>)}</select></label>
      <div className="partner-filter-fields">
        <label><span className="lab">Customer</span>{CONNECTED?<input aria-label="Customer" placeholder="Customer name" value={cust} onChange={e=>setCust(e.target.value)}/>:<select aria-label="Customer" value={cust} onChange={e=>setCust(e.target.value)}><option value="">All customers</option>{customers.map(c=><option key={c}>{c}</option>)}</select>}</label>
        <label><span className="lab">Date</span><select aria-label="Date" value={date} onChange={e=>setDate(e.target.value as DateFilter)}><option value="all">All time</option><option value="today">Today</option><option value="week">Last 7 days</option></select></label>
        <PartnerSearch label="Search orders" value={query} onChange={setQuery} placeholder="Order ID, item or customer"/>
      </div>
    </section>
    <p className="partner-list-summary" role="status">{list.length} orders</p>
    {list.length?<div className="partner-order-grid">{list.map(o=><OrderRow key={o.id} o={o}/>)}</div>:<Empty>{remote.controls.loading?"Loading orders…":"No orders in this view."}</Empty>}
    <ServerPageControls page={remote.controls} count={list.length} noun="orders"/>
    <DemoControls/>
  </>;
}
