import {RiderEarnings,RiderCashLedger} from './RiderOperations';
import { Link } from 'react-router-dom';
import { CONNECTED, connected } from '../services/connected';
import { Empty, ResponsiveTable, useToast,useServerPage,ServerPageControls } from '@swad/ui';
import { DEFAULT_RATE_CARD as RC, inr, longDate, nextWeeklyPayout } from '@swad/shared';
import { riderStats, useRider } from '../store/useRiderStore';
import { RiderHeading, RiderMetric, RiderSection } from '../components/RiderUI';
import { RiderIcon } from '../components/RiderIcon';

export default function Earnings() {
  const s=useRider();
  const toast=useToast();
  const t=riderStats(s);
  const remote=useServerPage<typeof s.orders[number]>(connected,'/rider/deliveries/page',{history:'done'});
  const done=CONNECTED?remote.items:s.orders.filter(o=>o.st==='done').slice().reverse();

  if(CONNECTED)return <><RiderHeading title="Earnings" description="Delivery pay, recorded settlements and COD activity."/><div className="sc-feature-actions"><Link className="btn alt" to="/tools/payout">Bank onboarding</Link><Link className="btn alt" to="/tools/cash">Submit cash receipt</Link><Link className="btn alt" to="/tools/shifts">Availability history</Link></div><RiderEarnings/><RiderCashLedger/></>;
  return <>
    <RiderHeading title="Earnings" description="Review delivery pay, payout schedule and cash collected."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/payout">Bank verification</Link><Link className="btn alt sm" to="/tools/cash">Cash deposits</Link></div>
    <section className="rider-metrics earnings-metrics" aria-label="Earnings overview">
      <RiderMetric label="Today" value={inr(t.today)} hint={`${t.n} deliveries`} icon="money" tone="positive"/>
      <RiderMetric label="This week" value={inr(t.week)} hint={`Next payout: ${longDate(nextWeeklyPayout())}`} icon="bank"/>
      <RiderMetric label="Cash in hand" value={inr(s.cash)} icon="wallet" tone={s.cash?'warning':'neutral'} hint={
        CONNECTED?<Link className="btn alt sm" to="/tools/cash">Submit collection receipt</Link>:<button className="btn alt sm" disabled={!s.cash} onClick={()=>toast(s.deposit())}><RiderIcon name="wallet"/> Deposit cash</button>
      }/>
    </section>
    <div className="rider-earnings-grid">
      <section className="card rider-panel rider-earnings-history">
        <RiderSection title="Per delivery" icon="deliveries" description={`${CONNECTED?(remote.counts.done??0):done.length} completed deliveries`}/>
        {done.length?<div className="rider-table"><ResponsiveTable head={['Order','Base','Distance','Peak','Tip','Total']}>
          {done.map(o=><tr key={o.id}><td><b>#{o.id}</b></td><td>{inr(o.pay.b)}</td><td>{inr(o.pay.d)}</td><td>{inr(o.pay.p)}</td><td>{inr(o.pay.tip)}</td><td><b className="rider-money">{inr(o.pay.t)}</b></td></tr>)}
        </ResponsiveTable></div>:<Empty>Completed deliveries appear here with a full breakdown.</Empty>}
        <ServerPageControls page={remote.controls} count={done.length} noun="deliveries"/>
      </section>
      <section className="card rider-panel rider-rate">
        <RiderSection title="Rate card" icon="wallet"/>
        <dl className="rider-rate-list">
          <div><dt>Base pay per delivery</dt><dd>{inr(RC.base)}</dd></div>
          <div><dt>Per km after the first {RC.freeKm} km</dt><dd>{inr(RC.perKm)}</dd></div>
          <div><dt>Peak hours 6 pm to 12 am</dt><dd>+{inr(RC.peak)}</dd></div>
          <div><dt>Customer tips</dt><dd>100% yours</dd></div>
        </dl>
        <p className="m rider-footnote">Sample rates for this prototype. Delivery pay is shown before you accept.</p>
      </section>
    </div>
  </>;
}
