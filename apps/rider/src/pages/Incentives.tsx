import {CONNECTED} from '../services/connected';
import {RiderIncentiveSummary} from './RiderOperations';
import { Badge } from '@swad/ui';
import { BONUS_SLABS, DEFAULT_RATE_CARD, inr } from '@swad/shared';
import { riderStats, useRider } from '../store/useRiderStore';
import { RiderHeading, RiderSection } from '../components/RiderUI';
import { RiderIcon } from '../components/RiderIcon';

export default function Incentives() {
  const s=useRider();
  const t=riderStats(s);
  const max=BONUS_SLABS[BONUS_SLABS.length-1][0];
  const atRisk=s.rej>1;
  const next=BONUS_SLABS.find(([n])=>n>t.n);
  if(CONNECTED)return <><RiderHeading title="Incentives" description="Review actual peak pay and customer tips."/><RiderIncentiveSummary/></>;
  return <>
    <RiderHeading title="Incentives" description="Track delivery milestones and bonus eligibility."/>
    <div className="rider-incentives-grid">
      <section className="card rider-panel rider-bonus-panel">
        <RiderSection title="Today's bonus" icon="reward" actions={<Badge tone={atRisk?'bad':'ok'}>{atRisk?'At risk':'On track'}</Badge>}/>
        <div className="bonus-summary">
          <div><span className="lab">Deliveries completed</span><strong>{t.n} <small>/ {max}</small></strong></div>
          <div className="bonus-next"><span className="lab">{next?'Next milestone':'Milestones'}</span><b>{next?`${next[0]-t.n} more for ${inr(next[1])}`:'All targets reached'}</b></div>
        </div>
        <progress className="bonus-progress" max={max} value={Math.min(t.n,max)} aria-label="Delivery milestone progress"/>
        <p className={`bonus-rule${atRisk?' bonus-risk':''}`}><RiderIcon name={atRisk?'alert':'shield'}/><span>Bonus applies only if you reject no more than 1 order. <b>Rejected today: {s.rej}.</b></span></p>
        <div className="bonus-slabs">
          {BONUS_SLABS.map(([n,b])=><div className={`bonus-slab${t.n>=n?' reached':''}`} key={n}>
            <span className="record-icon"><RiderIcon name={t.n>=n?'check':'reward'}/></span>
            <div><b>{n} deliveries</b><span className="m">{t.n>=n?'Milestone reached':`${n-t.n} more deliveries`}</span></div>
            <div className="bonus-amount"><strong>{inr(b)}</strong><Badge tone={t.n>=n?(atRisk?'bad':'ok'):'mute'}>{t.n>=n?(atRisk?'At risk':'Earned'):'Locked'}</Badge></div>
          </div>)}
        </div>
      </section>
      <section className="card rider-panel rider-peak">
        <RiderSection title="Peak hour boost" icon="bolt"/>
        <strong>{inr(DEFAULT_RATE_CARD.peak)} <small>extra per delivery</small></strong>
        <p className="m">6 pm to 12 am. Sample peak rates for the prototype.</p>
      </section>
    </div>
  </>;
}
