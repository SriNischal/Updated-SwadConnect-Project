import { LiveOrderTracking } from '@swad/ui';
import { CONNECTED, connected } from '../services/connected';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Badge, Empty, Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { useCustomer } from '../store/useCustomerStore';
import { STAGES, trackStage } from '../store/selectors';
import { Icon } from '../components/Icon';
import { Stars, VegMark, useTick } from '../components/Bits';
import { PageHeading, SectionHeading, CustomerEmpty } from '../components/CustomerUI';
import {OrderDocument,OrderCancellation} from './CustomerOperations';

const PAY_LABEL: Record<string, string> = { 'upi-gpay': 'Google Pay UPI', 'upi-phonepe': 'PhonePe UPI', 'upi-paytm': 'Paytm UPI', 'upi-id': 'UPI', card: 'Card', wallet: 'Swad Money', cod: 'Pay on delivery', online: 'Online payment' };

/** Stylised map: kitchen → home with the rider dot moving along the path. Swap for Google Maps / Mapbox later. */
type P = [number, number];
const bez = (a: P, b: P, c: P, d: P, t: number): P => {
  const u = 1 - t;
  return [0, 1].map((i) => u ** 3 * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t ** 3 * d[i]) as P;
};
/** Point on the route below (two cubic segments; the second control point mirrors the first's). */
const routePoint = (p: number): P =>
  p <= 0.5 ? bez([60, 260], [160, 250], [170, 120], [300, 140], p * 2) : bez([300, 140], [430, 160], [470, 70], [560, 80], (p - 0.5) * 2);

function MiniMap({ progress }: { progress: number }) {
  const path = 'M60 260 C 160 250, 170 120, 300 140 S 470 70, 560 80';
  const dot = routePoint(Math.max(0, Math.min(1, progress)));
  return (
    <div className="map" role="img" aria-label="Simulated route showing rider progress">
      <svg viewBox="0 0 620 340" width="100%" height="100%" preserveAspectRatio="xMidYMid meet">
        <defs>
          <pattern id="grid" width="40" height="40" patternUnits="userSpaceOnUse">
            <path d="M40 0H0V40" fill="none" stroke="var(--line)" strokeWidth="1" />
          </pattern>
        </defs>
        <rect width="620" height="340" fill="url(#grid)" />
        <path d="M0 200 H620 M220 0 V340 M440 0 V340 M0 60 H620" stroke="var(--line2)" strokeWidth="10" opacity=".5" />
        <path id="route" d={path} fill="none" stroke="var(--acc)" strokeWidth="5" strokeDasharray="10 8" strokeLinecap="round" />
        <circle cx="60" cy="260" r="14" fill="var(--panel)" stroke="var(--acc)" strokeWidth="4" />
        <text x="60" y="296" textAnchor="middle" fill="var(--ink)" fontSize="14" fontWeight="700">
          Kitchen
        </text>
        <circle cx="560" cy="80" r="14" fill="var(--ok)" />
        <text x="560" y="54" textAnchor="middle" fill="var(--ink)" fontSize="14" fontWeight="700">
          You
        </text>
        <circle r="12" cx={dot[0]} cy={dot[1]} fill="var(--acc)" stroke="#fff" strokeWidth="3" style={{ transition: 'cx 1s linear, cy 1s linear' }} />      </svg>
    </div>
  );
}

export default function Track() {
  const { id } = useParams();
  const s = useCustomer();
  const toast = useToast();
  const now = useTick(1000);
  const o = s.orders.find((x) => String(x.id) === id);
  const [food, setFood] = useState(0);
  const [rider, setRider] = useState(0);
  const [text, setText] = useState('');
  const [cancelOpen,setCancelOpen]=useState(false);
  const [receiptOpen,setReceiptOpen]=useState(false);

  if (!o)
    return (
      <Empty style={{ marginTop: '2.5rem' }}>
        Order not found. <Link to="/orders">See all orders</Link>
      </Empty>
    );

  const stage = o.cancelled ? 'placed' : trackStage(o, now);
  const idx = STAGES.findIndex(([k]) => k === stage);
  const progress = stage === 'picked' ? 0.15 : stage === 'arriving' ? 0.55 + Math.min(0.4, ((now - o.placedAt) / 1000 - 60) / 75) : stage === 'delivered' ? 1 : 0;
  const delivered = stage === 'delivered' && !o.cancelled;
  const secsSince = (now - o.placedAt) / 1000;
  const etaMin = CONNECTED?o.etaMinutes:Math.max(1, Math.round((90 - secsSince) / 3));
  const canCancel = CONNECTED?!!o.canCancel:!o.cancelled && !o.scheduledFor ? secsSince < 60 : !o.cancelled && !!o.scheduledFor;

  return (
    <div className="track-page">
      <PageHeading title={o.cancelled?'Order cancelled':o.scheduledFor?'Order scheduled':delivered?'Delivered. Enjoy your meal!':STAGES[idx][1]} subtitle={'#'+o.id+' · '+o.restaurantName} back={{to:'/orders',label:'All orders'}} side={o.cancelled?<Badge tone="bad">{o.payment==='cod'?'Cancelled':CONNECTED?'Cancelled · check refund status':'Cancelled · demo refund'}</Badge>:delivered?<Badge tone="ok">Delivered</Badge>:<Badge>{o.scheduledFor?'Scheduled':CONNECTED?'Live order status':'Tracking demo'}</Badge>}/>
      <section className={"tracking-hero"+(o.cancelled?" cancelled":delivered?" completed":"")} aria-label="Delivery status">
        <span className="tracking-hero-icon"><Icon name={o.cancelled?'x':delivered?'check':o.scheduledFor?'calendar':'bike'}/></span>
        <div><span className="tracking-hero-label">{o.cancelled?'Status':delivered?'Order completed':o.scheduledFor?'Delivery slot':'Estimated arrival'}</span>
          <strong>{o.cancelled?'Cancelled':delivered?'Delivered':o.scheduledFor?o.scheduledFor:etaMin?'About '+etaMin+' min':'Awaiting kitchen confirmation'}</strong>
          <p>{o.cancelled||delivered?new Date(o.placedAt).toLocaleString('en-IN'):o.scheduledFor?'Your scheduled delivery is saved.':(CONNECTED?'Kitchen estimate · ':'Simulated delivery time · ')+o.restaurantName}</p>
        </div>
      </section>

      <div className="track">
          {!o.cancelled && !delivered && (
            <section className="card delivery-code">
              <div className="delivery-code-label"><Icon name="shield"/> Your delivery code</div>
              <div className="code">{o.handoverCode}</div>
              <p className="m" style={{ margin: 0 }}>
                Share this only when the rider hands over your food. They enter it in the rider app.
              </p>
            </section>
          )}


        <div className="track-progress">
          {!CONNECTED&&!o.scheduledFor && !o.cancelled && <><MiniMap progress={progress}/><p className="map-caption m">Simulated delivery route</p></>}
          {CONNECTED&&!o.cancelled&&!delivered&&<LiveOrderTracking key={o.id} client={connected} orderId={o.id} browserKey={import.meta.env.VITE_GOOGLE_MAPS_API_KEY}/>}
          <section className="card timeline-card">
            <SectionHeading title="Order progress" icon="clock"/>
            <ul className="timeline">
              {STAGES.map(([k, label], i) => (
                <li key={k} aria-current={!o.cancelled&&i===idx?"step":undefined} className={o.cancelled ? '' : i < idx || delivered ? 'done' : i === idx ? 'now' : ''}>
                  <span className="b">{(i < idx || delivered) && !o.cancelled && <Icon name="check" size={14} />}</span>
                  <div>
                    <b>{label}</b>
                    <div className="m">
                      {k === 'placed' && `Payment method: ${PAY_LABEL[o.payment] ?? o.payment}`}
                      {k === 'preparing' && 'The kitchen has accepted your order'}
                      {k === 'assigned' && `${o.rider.name} is heading to the kitchen`}
                      {k === 'picked' && 'Food is sealed and on the bike'}
                      {k === 'arriving' && 'Your rider is nearby'}
                      {k === 'delivered' && 'Handed over with your delivery code'}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            <p className="m" style={{ marginBottom: 0 }}>
              {CONNECTED?'Updates are reported by the restaurant and rider apps. Location and route data appear when available.':'Demo: stages move on a 90-second clock. Real status will come from the partner and rider apps.'}
            </p>
          </section>
        </div>

        <div className="track-details">
          {idx >= 2 && !o.cancelled && (
            <section className="card">
              <SectionHeading title="Delivery partner" icon="bike"/><div className="track-rider">
                <div className="avatar" style={{ display: 'grid', placeItems: 'center' }}>
                  {o.rider.name.charAt(0)}
                </div>
                <div style={{ flex: 1 }}>
                  <b>{o.rider.name}</b>
                  <div className="m">
                    {o.rider.vehicle} · ★ {o.rider.rating}
                  </div>
                </div>
                <button className="pillbtn" aria-label="Call rider" disabled={CONNECTED} onClick={() => toast('Calling is not connected in this demo. A production service would use a masked number.')}>
                  <Icon name="phone" />
                </button>
                <button className="pillbtn" aria-label="Chat with rider" disabled={CONNECTED} onClick={() => toast('In-app chat arrives with the API.')}>
                  <Icon name="chat" />
                </button>
              </div>
            </section>
          )}

          {delivered && (
            <section className="card">
              {o.rating ? (
                <>
                  <h2>Thanks for rating</h2>
                  <p className="m">
                    Food {o.rating.food}★ · Delivery {o.rating.rider}★{o.rating.text ? ` · “${o.rating.text}”` : ''}
                  </p>
                </>
              ) : (
                <>
                  <SectionHeading title="How was it?" icon="star"/>
                  <div className="lab" style={{ marginTop: '0.75rem' }}>
                    Food from {o.restaurantName}
                  </div>
                  <Stars value={food} onChange={setFood} label="Rate the food" />
                  <div className="lab" style={{ marginTop: '0.5rem' }}>
                    Delivery by {o.rider.name}
                  </div>
                  <Stars value={rider} onChange={setRider} label="Rate the delivery" />
                  <textarea rows={2} placeholder="Anything we should know? (optional)" aria-label="Review" value={text} onChange={(e) => setText(e.target.value)} style={{ marginTop: '0.625rem' }} />
                  <button
                    className="btn"
                    style={{ marginTop: '0.625rem' }}
                    disabled={!food || !rider}
                    onClick={async () => {
                      if(CONNECTED){try{await connected.command('rateOrder',[o.id,food,rider,text.trim()]);}catch{}return;}
                      s.rateOrder(o.id, food, rider, text.trim());
                      toast('Thanks! Your rating helps the kitchen and rider.');
                    }}
                  >
                    Submit rating
                  </button>
                </>
              )}
            </section>
          )}

          <section className="card">
            <SectionHeading title="Order summary" icon="bag"/>
            {o.lines.map((l) => (
              <div key={l.key} className="billrow">
                <span>
                  <VegMark diet={l.diet} /> {l.qty} × {l.name}
                  {l.options.length ? <span className="m"> ({l.options.join(', ')})</span> : null}
                </span>
                <span>{inr(l.unit * l.qty)}</span>
              </div>
            ))}
            <div className="billrow total">
              <span>{CONNECTED?"Order total":"Paid"}</span>
              <span>{inr(o.bill.total)}</span>
            </div>
            <div className="m">{o.address}</div>
            {o.instructions.length > 0 && <div className="m">Instructions: {o.instructions.join(', ')}</div>}
            {o.note && <div className="m">Kitchen note: {o.note}</div>}
          </section>

          <section className="card">
            <SectionHeading title="Need help?" icon="help"/>
            <div className="seg" style={{ marginTop: '0.625rem' }}>
              {canCancel && (
                <button className="btn bad" onClick={()=>setCancelOpen(true)}>
                  Cancel order
                </button>
              )}
              <Link className="btn alt" to={CONNECTED?"/help?order="+o.id:"/help"}>
                Report an issue
              </Link>
              <button className="btn alt" onClick={() => CONNECTED?setReceiptOpen(true):toast('Order summaries are available in connected mode.')}>
                Order summary & payment
              </button>
            </div>
            {!canCancel && !o.cancelled && !delivered && <p className="m">{CONNECTED?'The kitchen has accepted your order. Contact support if you need help.':'Free cancellation ended after 60 seconds because the kitchen started cooking.'}</p>}
          </section>
        </div>
      </div>
      {receiptOpen&&CONNECTED&&<OrderDocument orderId={o.id} onClose={()=>setReceiptOpen(false)}/>}
      {cancelOpen&&CONNECTED&&<OrderCancellation orderId={o.id} onClose={()=>setCancelOpen(false)}/>}
      {cancelOpen&&!CONNECTED&&<Modal title="Cancel order?" onClose={()=>setCancelOpen(false)} closeLabel="Keep order" actions={<button className="btn bad" disabled={!canCancel} onClick={async()=>{if(!canCancel)return;if(CONNECTED){try{await connected.command('cancelOrder',[o.id]);setCancelOpen(false);}catch{}return;}s.cancelOrder(o.id);setCancelOpen(false);toast(o.payment==='cod'?'Order cancelled':'Order cancelled. Demo refund added to Swad Money.');}}>Confirm cancellation</button>}><p>{canCancel?'Your order will be cancelled.':'The free cancellation window has ended.'}</p></Modal>}
    </div>
  );
}
