import { Link } from 'react-router-dom';
import {PartnerSettlements} from './PartnerOperations';
import { CONNECTED,connected } from '../services/connected';
import { Empty, ResponsiveTable } from '@swad/ui';
import { GST_ON_COMMISSION, inr, longDate, nextWeeklyPayout, restaurantSettlement, sum } from '@swad/shared';
import { usePartner } from '../store/usePartnerStore';
import { PartnerHeading, PartnerMetric, PartnerSection } from '../components/PartnerUI';

export default function Payouts(){
  const s=usePartner();
  const rows=s.orders.filter(o=>o.st==='delivered').reverse().map(o=>({o,...(o.settlement??restaurantSettlement(o.sub,s.commission))}));
  const sales=sum(rows,x=>x.o.settlement?.gross??x.o.sub);
  if(CONNECTED)return <><PartnerHeading title="Payouts" description="Settlement records for your selected restaurant."/><div className="sc-feature-actions"><Link className="btn alt" to="/tools/banking">Banking onboarding</Link></div><PartnerSettlements key={connected.selectedRestaurant}/></>;
  return <>
    <PartnerHeading title="Payouts" description="Review delivered orders, deductions and expected settlement."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/banking">Banking setup</Link><Link className="btn alt sm" to="/tools/reports">Sales reports</Link></div>
    <div className="partner-metrics partner-overview">
      <PartnerMetric label="Next payout" value={inr(sum(CONNECTED?rows.filter(x=>!x.o.paid):rows,x=>x.net))} hint={CONNECTED?'Outstanding recorded amount':`Expected ${longDate(nextWeeklyPayout())}`} icon="wallet" tone="positive"/>
      <PartnerMetric label="Gross sales" value={inr(sales)} hint={`${rows.length} delivered orders`} icon="money"/>
      <PartnerMetric label={`Commission (${s.commission}%)`} value={inr(sum(rows,x=>x.commission))} hint="Charged by SwadConnect" icon="document"/>
      <PartnerMetric label="GST on commission" value={inr(sum(rows,x=>x.gst))} hint={`At ${GST_ON_COMMISSION}%`} icon="document"/>
    </div>
    <section className="card partner-panel">
      <PartnerSection title="Settlement breakdown" icon="orders" description={`${rows.length} completed orders`}/>
      {rows.length?<div className="partner-table"><ResponsiveTable head={['Order','Customer','Order value','Commission','GST','You receive']}>
        {rows.map(x=><tr key={x.o.id}><td><b>#{x.o.id}</b></td><td>{x.o.cust}</td><td>{inr(x.o.settlement?.gross??x.o.sub)}</td><td>{inr(x.commission)}</td><td>{inr(x.gst)}</td><td><b className="partner-money">{inr(x.net)}</b></td></tr>)}
      </ResponsiveTable></div>:<Empty>No delivered orders yet. Delivered orders appear here with their commission breakdown.</Empty>}
      <p className="m partner-footnote">{CONNECTED?"Settlement amounts use stored order terms. Admin records external payments; no bank transfer occurs in this app.":"Payout values are calculated from demo orders. No real settlement is processed."}</p>
    </section>
  </>;
}
