import { Link } from 'react-router-dom';
import { Badge, Empty, Switch, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { partnerStats, usePartner } from '../store/usePartnerStore';
import { OrderRow } from '../components/OrderRow';
import { DemoControls } from '../components/DemoControls';
import { PartnerHeading, PartnerMetric, PartnerSection } from '../components/PartnerUI';
import { PartnerIcon } from '../components/PartnerIcon';

const REOPEN=['','In 1 hour','In 2 hours','Tomorrow morning'];
export default function Overview() {
  const s=usePartner();const toast=useToast();const t=partnerStats(s);
  const live=s.orders.filter(o=>!['delivered','rejected','cancelled'].includes(o.st)).slice().sort((a,b)=>Number(b.st==='placed')-Number(a.st==='placed')||b.at-a.at).slice(0,4);
  const work=<section className="card partner-panel">
    <PartnerSection title="Orders needing you" icon="orders" actions={<Link className="link" to="/orders">All orders <PartnerIcon name="chevron"/></Link>} description={`${t.newc} new · ${t.live} live`}/>
    {live.length?<div className="partner-order-list">{live.map(o=><OrderRow key={o.id} o={o}/>)}</div>:<Empty>No live orders right now. New orders appear here.</Empty>}
  </section>;
  const performance=<section className="card partner-panel">
    <PartnerSection title="Performance" icon="insights"/>
    <dl className="partner-performance">
      {[
        ['Acceptance rate',`${t.acc}%`,'Of orders received'],
        ['Average prep time',t.prep?`${t.prep} min`:'—','Accepted to ready'],
        ['Cancellation rate',`${t.canc}%`,'Rejected or cancelled'],
        ['Average order value',inr(t.aov),`${s.overviewStats?.delivered??s.orders.filter(o=>o.st==='delivered').length} delivered`]
      ].map(([label,value,hint])=><div key={label}><dt>{label}</dt><dd>{value}</dd><p className="m">{hint}</p></div>)}
    </dl>
    <Link className="link" to="/insights">View insights <PartnerIcon name="chevron"/></Link>
  </section>;
  return <>
    <PartnerHeading title={s.p.name} description={`${s.p.area}, ${s.p.city}`}><Link className="btn alt sm" to="/profile"><PartnerIcon name="store"/> Restaurant profile</Link><Link className="btn alt sm" to="/tools">Business tools</Link></PartnerHeading>
    <section className={`card partner-store-status${s.approved&&s.accepting?' accepting':''}`} aria-label="Restaurant availability">
      <div className="partner-store-intro"><span className="partner-section-icon"><PartnerIcon name="store"/></span><div>
        <div className="partner-store-title"><h2>{!s.approved?'Approval pending':s.accepting?'Accepting orders':'Store closed'}</h2><Badge tone={s.approved?'ok':'warn'}>{s.approved?'Approved':'Pending'}</Badge></div>
        <p className="m">{!s.approved?'SwadConnect operations must approve your kitchen before customers can order.':s.accepting?'Your kitchen is available for new orders.':'New orders are paused until you reopen.'}</p>
      </div></div>
      <div className="partner-store-controls">
        <div className="partner-toggle-group" role="group" aria-label="Order status">
          <button className={`chip${s.accepting?' on':''}`} aria-pressed={s.accepting} onClick={()=>{s.setAccepting(true);toast('Accepting orders');}}>Accepting orders</button>
          <button className={`chip${!s.accepting?' on':''}`} aria-pressed={!s.accepting} onClick={()=>{s.setAccepting(false);toast('Store closed');}}>Closed</button>
        </div>
        {!s.accepting&&<label className="partner-reopen"><span className="lab">Reopens</span><select aria-label="Reopens" value={s.reopen} onChange={e=>s.setReopen(e.target.value)}>{REOPEN.map(x=><option key={x} value={x}>{x||'When I open it'}</option>)}</select></label>}
        <div className="partner-switch-row"><span>Auto-accept new orders</span><Switch checked={s.auto} label="Auto-accept new orders" onChange={()=>{s.toggleAuto();toast(!s.auto?'New orders will be accepted automatically':'Auto-accept off');}}/></div>
      </div>
    </section>
    {live.length>0&&work}
    <section className="partner-overview" aria-label="Today's overview">
      <PartnerSection title="Today's overview" actions={<Link className="link" to="/payouts">Payouts <PartnerIcon name="chevron"/></Link>}/>
      <div className="partner-metrics">
        <PartnerMetric label="Today's earnings" value={inr(t.today)} hint={`After commission · ${inr(t.week)} this week`} icon="money" tone="positive"/>
        <PartnerMetric label="Delivered today" value={t.del} hint={`${t.placed} orders placed today`} icon="check"/>
        <PartnerMetric label="Live orders" value={t.live} hint={`${t.newc} awaiting acceptance`} icon="orders" tone={t.newc?'warning':'neutral'}/>
        <PartnerMetric label="Rating" value={t.rating} hint={`${s.overviewStats?.reviewCount??s.reviews.length} reviews · ${s.overviewStats?.dishCount??s.dishes.length} dishes`} icon="star" tone="accent"/>
      </div>
    </section>
    {live.length?performance:<div className="partner-two-column">{work}{performance}</div>}
    <DemoControls/>
  </>;
}
