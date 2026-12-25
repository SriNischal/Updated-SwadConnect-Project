import {useState} from 'react';
import { CONNECTED, connected } from '../services/connected';
import { Link } from 'react-router-dom';
import { Badge, Empty, useToast } from '@swad/ui';
import { BONUS_SLABS, inr } from '@swad/shared';
import { ZONES } from '../data/constants';
import { riderStats, useRider, isVerified } from '../store/useRiderStore';
import { DeliveryCard } from '../components/DeliveryCard';
import { RiderIcon } from '../components/RiderIcon';
import { RiderHeading, RiderMetric, RiderSection } from '../components/RiderUI';

export default function Home() {
  const s=useRider();
  const toast=useToast();
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  async function availability(){if(busy)return;setBusy(true);setError('');try{if(CONNECTED){await connected.command('toggleOnline');toast(s.online?'You are offline':'You are online');}else toast(s.toggleOnline());}catch(e){setError(e instanceof Error?e.message:'Availability update failed');}finally{setBusy(false);}}
  const t=riderStats(s);
  const nextBonus=BONUS_SLABS.find(([n])=>n>t.n);
  const hasJobs=!!t.active||(s.online&&t.requests.length>0);
  const verified=isVerified(s);
  const work=<div className="rider-work-panels">
    <section className="card rider-panel">
      <RiderSection title="Current delivery" icon="deliveries"/>
      {t.active?<DeliveryCard key={t.active.id} o={t.active}/>:<Empty>No delivery in progress.</Empty>}
    </section>
    <section className="card rider-panel">
      <RiderSection title="New requests" icon="bell" actions={s.online?<Badge tone={t.requests.length?'warn':'mute'}>{t.requests.length} new</Badge>:undefined}/>
      {!s.online?<Empty>You are offline. Go online to get requests.</Empty>:t.requests.length?
        <div className="rider-request-list">{t.requests.map(o=><DeliveryCard key={o.id} o={o}/>)}</div>:
        <Empty>Looking for orders near you…</Empty>}
      {!CONNECTED&&<div className="rider-demo-controls"><div><b>Demo controls</b><span className="m">{s.online?'Generate a sample delivery request.':'Go online first.'}</span></div>
        <button className="btn alt sm" disabled={!s.online} onClick={()=>toast(s.createTestRequest())}>Create test request</button>
      </div>}
    </section>
  </div>;

  return <>
    <RiderHeading title={`Hi, ${s.p.name.trim().split(/\s+/)[0]||'Rider'}`} description={`${s.p.vehicle} · ${s.p.city}`}/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/navigation">Navigation tools</Link><Link className="btn alt sm" to="/tools/safety">Safety</Link>{CONNECTED&&<Link className="btn alt sm" to="/tools/notifications">Notifications</Link>}</div>
    <section className={`card rider-shift-panel${s.online?' shift-online':''}`} aria-label="Availability and shift">
      <div className="shift-intro"><span className="shift-icon"><RiderIcon name="power"/></span><div><div className="shift-status"><h2>{s.online?'You are online':'You are offline'}</h2><Badge tone={s.online?'ok':'warn'}>{s.online?'Available':'Offline'}</Badge></div>
        <p className="m">{s.online?(t.active?'Complete your current delivery before going offline.':'Ready to receive delivery requests.'):(verified?'Go online when you are ready to deliver.':'Verify your documents to start delivering.')}</p>
      </div></div>
      <div className="shift-controls">
        <div className="shift-mode" role="group" aria-label="Shift type">
          <button className={`chip${s.shift==='full'?' on':''}`} aria-pressed={s.shift==='full'} onClick={()=>s.setShift('full')}>Full-time</button>
          <button className={`chip${s.shift==='part'?' on':''}`} aria-pressed={s.shift==='part'} onClick={()=>s.setShift('part')}>Part-time</button>
        </div>
        <button className={`btn rider-availability ${s.online?'bad':'go'}`} disabled={busy||(CONNECTED&&((!verified&&!s.online)||(!!t.active&&s.online)))} onClick={()=>void availability()}><RiderIcon name="power"/>{s.online?'Go offline':'Go online'}</button>
      </div>
      {error&&<p role="alert" className="rider-field-error">{error}</p>}{CONNECTED&&!verified&&<Link className="btn alt sm" to="/tools/documents">Request verification</Link>}
    </section>
    {hasJobs&&work}
    <section className="rider-overview" aria-label="Today's overview">
      <RiderSection title={CONNECTED?"Recent overview":"Today's overview"} actions={<Link className="link" to="/earnings">Earnings <RiderIcon name="chevron"/></Link>}/>
      <div className="rider-metrics">
        <RiderMetric label={CONNECTED?"Earnings · last 24h":"Today's earnings"} value={inr(t.today)} hint={`${inr(t.week)} ${CONNECTED?"last 7 days":"this week"}`} icon="money" tone="positive"/>
        <RiderMetric label={CONNECTED?"Deliveries · last 24h":"Deliveries today"} value={t.n} hint={CONNECTED?'Completed deliveries':nextBonus?`Next bonus at ${nextBonus[0]}`:'All targets reached'} icon="deliveries"/>
        <RiderMetric label={CONNECTED?"Availability":"Hours online"} value={CONNECTED?(s.online?"Online":"Offline"):t.hrs} hint={CONNECTED?<Link to="/tools/shifts">View tracked shifts</Link>:"Today"} icon="clock"/>
        <RiderMetric label="Cash in hand" value={inr(s.cash)} hint={s.cash?(CONNECTED?'Arrange cash collection with admin':'Deposit it on Earnings'):'Nothing to deposit'} icon="wallet" tone={s.cash?'warning':'neutral'}/>
      </div>
    </section>
    <div className={`rider-home-lower${hasJobs?' rider-demand-only':''}`}>
      {!hasJobs&&work}
      {!CONNECTED&&<section className="card rider-panel rider-demand">
        <RiderSection title="Where is demand?" icon="pin" description="Sample delivery demand by area"/>
        <div className="rider-zones">
          {ZONES.map(([name,level])=><div className={`rider-zone demand-${level}`} key={name}>
            <div><RiderIcon name="pin"/><strong>{name}</strong></div>
            <div><span className="zone-bars" aria-hidden="true">{[1,2,3].map(i=><i key={i} className={i<=level?'filled':''}/>)}</span><span>{['','Low','Medium','High'][level]} demand</span></div>
          </div>)}
        </div>
        <p className="m rider-footnote">Illustrative area demand only; not live order availability.</p>
      </section>}
    </div>
  </>;
}
