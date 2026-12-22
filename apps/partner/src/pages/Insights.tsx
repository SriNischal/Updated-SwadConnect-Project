import type { CSSProperties } from 'react';
import { Empty } from '@swad/ui';
import { inr } from '@swad/shared';
import { partnerStats,usePartner } from '../store/usePartnerStore';
import { PartnerHeading,PartnerMetric,PartnerSection } from '../components/PartnerUI';
const hourLabel=(h:number)=>`${h%12||12}${h<12?' am':' pm'}`;
export default function Insights(){
  const s=usePartner();const t=partnerStats(s);const D=s.orders.filter(o=>o.st==='delivered');
  const days=Array.from({length:7},(_,i)=>{const d=new Date();d.setDate(d.getDate()-6+i);return{l:d.toLocaleDateString('en-IN',{weekday:'short'}),k:d.toDateString(),v:0};});
  D.forEach(o=>{const d=days.find(x=>x.k===new Date(o.at).toDateString());if(d)d.v+=o.sub;});
  const max=Math.max(1,...days.map(d=>d.v));
  const top:Record<string,number>={};const hrs:Record<number,number>={};
  s.orders.forEach(o=>{const h=new Date(o.at).getHours();hrs[h]=(hrs[h]||0)+1;if(o.st==='rejected'||o.st==='cancelled')return;const m=/^(\d+) × (.+)$/.exec(o.items);if(m)top[m[2]]=(top[m[2]]||0)+ +m[1];});
  const dishes=Object.entries(top).sort((a,b)=>b[1]-a[1]).slice(0,5);
  const peak=Object.entries(hrs).sort((a,b)=>b[1]-a[1])[0];const n=s.orders.length;
  const funnel:[string,number][]=[['Orders received',n],['Accepted',s.orders.filter(o=>o.st!=='placed'&&o.st!=='rejected').length],['Delivered',D.length]];
  return <>
    <PartnerHeading title="Insights" description="Understand sales, preparation and customer demand."/>
    <div className="partner-metrics partner-overview">
      <PartnerMetric label="Sales (7 days)" value={inr(days.reduce((a,d)=>a+d.v,0))} hint={`${D.length} delivered orders total`} icon="money" tone="positive"/>
      <PartnerMetric label="Avg order value" value={inr(t.aov)} icon="orders"/>
      <PartnerMetric label="Cancelled / rejected" value={`${t.canc}%`} hint="Of all orders" icon="alert" tone="warning"/>
      <PartnerMetric label="Busiest hour" value={peak?hourLabel(+peak[0]):'—'} hint={peak?`${peak[1]} orders`:'No data yet'} icon="clock"/>
    </div>
    <div className="partner-two-column">
      <section className="card partner-panel partner-chart-panel">
        <PartnerSection title="Sales by day" icon="insights" description="Last 7 days · delivered order value"/>
        <div className="partner-sales-chart" role="img" aria-label={days.map(d=>`${d.l}: ${inr(d.v)}`).join('; ')}>
          {days.map(d=><div className="partner-chart-day" key={d.k}><span className="partner-chart-value">{inr(d.v)}</span><div className="partner-chart-track"><i style={{height:`${d.v/max*100}%`,'--bar-width':`${d.v/max*100}%`} as CSSProperties}/></div><span className="m">{d.l}</span></div>)}
        </div>
      </section>
      <section className="card partner-panel"><PartnerSection title="Order funnel" icon="orders"/>
        <div className="partner-funnel">{funnel.map(([label,v])=><div key={label}><div><b>{label}</b><strong>{v}</strong></div><progress max={Math.max(n,1)} value={v} aria-label={label}/></div>)}</div>
      </section>
    </div>
    <section className="card partner-panel"><PartnerSection title="Top dishes" icon="menu" description="Quantity ordered, excluding cancelled and rejected orders"/>
      {dishes.length?<div className="partner-ranked-list">{dishes.map(([dish,count],i)=><div key={dish}><span className="partner-rank">{i+1}</span><strong>{dish}</strong><span className="m">{count} ordered</span></div>)}</div>:<Empty>Top dishes appear after your first orders.</Empty>}
    </section>
  </>;
}
