import {CONNECTED} from '../services/connected';
import {OperationsDashboard} from './AdminOperations';
import { Link } from 'react-router-dom';
import { Badge } from '@swad/ui';
import { DAY, LIVE_ORDER_STATUSES, inr, sum } from '@swad/shared';
import { useAdmin } from '../store/useAdminStore';
import { pendingCounts } from '../store/selectors';
import { AdminIcon, type IconName } from '../components/AdminIcon';
import { Metric, PageHeader } from '../components/AdminUI';

export default function Dashboard() {return CONNECTED?<OperationsDashboard/>:<DemoDashboard/>;}
function DemoDashboard() {
  const s = useAdmin();
  const delivered = s.orders.filter((o) => o.st === 'delivered');
  const today = s.orders.filter((o) => Date.now() - o.at < DAY);
  const live = s.orders.filter((o) => LIVE_ORDER_STATUSES.includes(o.st)).length;
  const gmv = sum(delivered, (o) => o.total);
  const commission = sum(delivered, (o) => (o.sub * (s.rests.find((r) => r.id === o.rest)?.comm ?? 0)) / 100);
  const cancelled = s.orders.filter((o) => o.st === 'cancelled' || o.st === 'rejected').length;
  const p = pendingCounts(s);
  const d=s.dashboard;
  const total=d?.total??s.orders.length;
  const hours = Array.from({ length: 8 }, (_, i) => ({ label: `${String(i*3).padStart(2,'0')}:00`, v: 0 }));
  if(d)d.hours.forEach((v,i)=>hours[i].v=v);else s.orders.forEach((o) => hours[Math.floor(new Date(o.at).getHours() / 3)].v++);
  const max = Math.max(1, ...hours.map((h) => h.v));
  const attention: {label:string;count:number;to:string;icon:IconName}[] = [
    {label:'Unassigned orders',count:p.unassigned,to:'/orders',icon:'orders'},
    {label:'Restaurants awaiting approval',count:p.restaurants,to:'/restaurants',icon:'restaurants'},
    {label:'Rider documents to review',count:p.riders,to:'/riders',icon:'riders'},
    {label:'Open support tickets',count:p.tickets,to:'/support',icon:'support'},
  ];
  const totalPending=attention.reduce((n,a)=>n+a.count,0);
  return <>
    <PageHeader title="Dashboard" description="Monitor orders, earnings and delivery operations.">
      <Link to="/orders" className="btn alt"><AdminIcon name="orders"/> Manage orders <AdminIcon name="chevron"/></Link>
    </PageHeader>
    <section className="admin-metrics" aria-label="Key performance indicators">
      <Metric label="Orders today" value={d?.today??today.length} hint={`${d?.live??live} live now`} icon="orders" tone="accent"/>
      <Metric label="Order value" value={inr(d?.gmv??gmv)} hint="Delivered orders" icon="money"/>
      <Metric label="Commission earned" value={inr(d?.commission??commission)} hint="Before GST" icon="percent"/>
      <Metric label="Riders online" value={d?.online??s.riders.filter(r=>r.on).length} hint={`of ${d?.verified??s.riders.filter(r=>r.kyc==='verified').length} verified`} icon="riders" tone="positive"/>
      <Metric label="Cancellation rate" value={`${total?Math.round((d?.cancelled??cancelled)/total*100):0}%`} hint="Rejected or cancelled" icon="cancel" tone="warning"/>
    </section>
    <div className="admin-dashboard-grid">
      <section className="card admin-attention">
        <div className="admin-section-heading"><div><h2>Needs attention</h2><p className="m">{totalPending} pending items</p></div><span className="section-icon"><AdminIcon name="activity"/></span></div>
        <div className="attention-list">
          {attention.map(a=><Link to={a.to} className="attention-item" key={a.to} aria-label={`${a.label}: ${a.count}, open page`}>
            <span className="attention-icon"><AdminIcon name={a.icon}/></span><span className="attention-copy">{a.label}</span><Badge tone={a.count?'warn':'ok'}>{a.count}</Badge><AdminIcon name="chevron" className="attention-arrow"/>
          </Link>)}
        </div>
      </section>
      <section className="card admin-chart">
        <div className="admin-section-heading"><div><h2>Orders by time of day</h2><p className="m">All {total} orders · 3-hour intervals{d?" (IST)":""}</p></div><span className="section-icon"><AdminIcon name="clock"/></span></div>
        <div className="admin-bars" role="list" aria-label="Orders by three-hour interval">
          {hours.map((h,i)=><div className="admin-bar-row" key={h.label} role="listitem" aria-label={`${h.label} to ${String((i+1)*3).padStart(2,'0')}:00, ${h.v} orders`}>
            <span className="bar-label">{h.label}</span><span className="bar-track" aria-hidden="true"><span className="bar-fill" style={{width:`${h.v/max*100}%`}}/></span><b className="bar-num">{h.v}</b>
          </div>)}
        </div>
      </section>
    </div>
  </>;
}
