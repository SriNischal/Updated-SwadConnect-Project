import { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Empty, Modal, useToast, useMeasuredHeight } from '@swad/ui';
import { inr } from '@swad/shared';
import { restaurantById } from '../data/catalog';
import { isRestaurantServiceable } from '../lib/nearby';
import { locationLabel } from '../data/locations';
import { COUPONS, DONATION, FREE_DELIVERY_ABOVE, INSTRUCTIONS, MEMBERSHIP_PRICE, PAYMENT_METHODS } from '../data/content';
import { useCustomer } from '../store/useCustomerStore';
import { computeBill, couponDiscount, isFirstOrder, itemTotal } from '../store/selectors';
import { useT } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { Img, VegMark } from '../components/Bits';
import { LocationModal } from '../components/LocationModal';

function slots() {
  const out: string[] = [];
  const d = new Date();
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  d.setHours(d.getHours() + 1);
  for (let i = 0; i < 8; i++) {
    const end = new Date(d.getTime() + 30 * 60000);
    const day = d.toDateString() === new Date().toDateString() ? 'Today' : 'Tomorrow';
    const f = (x: Date) => x.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });
    out.push(`${day}, ${f(d)} – ${f(end)}`);
    d.setTime(d.getTime() + 90 * 60000);
  }
  return out;
}

function CheckoutAction({total,label,onPlace,disabled}:{total:number;label:string;onPlace:()=>void;disabled:boolean}){
  const ref=useRef<HTMLDivElement>(null);
  useMeasuredHeight(ref,'--checkout-space');
  return <div className="checkout-confirm" ref={ref}><div className="checkout-confirm-total"><small>Total</small><b>{inr(total)}</b><a href="#bill-details">View bill</a></div><button className="btn lg" onClick={onPlace} disabled={disabled}><span>{label}</span><span className="confirm-price">{inr(total)}</span></button></div>;
}

export default function Checkout() {
  const s = useCustomer();
  const t = useT();
  const nav = useNavigate();
  const toast = useToast();
  const [instructions, setInstructions] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const [mode, setMode] = useState<'now' | 'schedule'>(location.hash === '#schedule' ? 'schedule' : 'now');
  const [slot, setSlot] = useState(slots()[0]);
  const [payment, setPayment] = useState('upi-gpay');
  const [code, setCode] = useState('');
  const [couponsOpen, setCouponsOpen] = useState(false);
  const [addrOpen, setAddrOpen] = useState(false);
  const [customTip, setCustomTip] = useState('');
  const [couponError,setCouponError]=useState('');
  const [placeError,setPlaceError]=useState('');

  const r = restaurantById(s.cart.restaurantId ?? '');
  const bill = computeBill(s);
  const addr = s.addresses.find((a) => a.id === s.addressId);
  const items = itemTotal(s);
  const serviceable=!!(r&&addr&&isRestaurantServiceable(addr,r.id));

  if (!r || !s.cart.lines.length)
    return (
      <Empty style={{ marginTop: '2.5rem', padding: '3.75rem' }}>
        <Icon name="bag" size={40} />
        <h2 style={{ fontFamily: 'var(--serif)', fontSize: '1.75rem', color: 'var(--ink)' }}>Your cart is empty</h2>
        <p>Add dishes from a kitchen to see your bill here.</p>
        <Link className="btn" to="/">
          Browse kitchens
        </Link>
      </Empty>
    );

  const apply = (c: string) => {
    const code = c.trim().toUpperCase();
    const coupon = COUPONS.find((x) => x.code === code);
    if (!coupon) return setCouponError('That code is not valid.');
    if (coupon.firstOrderOnly && !isFirstOrder(s)) return setCouponError(`${code} is for your first order only.`);
    if (items < coupon.min) return setCouponError(`Add ${inr(coupon.min - items)} more to use ${code}.`);
    setCouponError('');
    s.applyCoupon(code);
    setCouponsOpen(false);
    toast(`${code} applied. You save ${inr(couponDiscount(s, code))}`);
  };

  const place = () => {
    if (!addr) return toast('Add a delivery address for this location');
    if (!serviceable) return toast('This restaurant cannot deliver to the selected address. Change location.');
    if (payment === 'wallet' && s.wallet < bill.total) {setPlaceError('Not enough Swad Money. Pick another method or add money.');document.getElementById('bill-details')?.scrollIntoView({block:'start'});return;}
    // TODO(api): POST /customer/orders, then redirect to the payment gateway for UPI and cards.
    let id:number;
    try { id=s.placeOrder({ payment, instructions, note: note.trim(), scheduledFor: mode === 'schedule' ? slot : undefined }); }
    catch(error){return setPlaceError(error instanceof Error?error.message:'Unable to place order');}
    toast(mode === 'schedule' ? 'Order scheduled' : 'Order placed');
    nav(`/orders/${id}`);
  };

  const suggestions = serviceable ? r.menu.filter((d) => !s.cart.lines.some((l) => l.dishId === d.id) && d.price <= 150 && (!s.vegMode || d.diet === 'veg')).slice(0, 4) : [];
  const toFree = FREE_DELIVERY_ABOVE - items;

  return (
    <div className="checkout-page">
      <Link className="back-link" to={`/r/${r.id}`}><Icon name="arrowL"/> Back to menu</Link>
      <h1 className="page-title">Checkout</h1>
      <p className="m page-subtitle">{r.name} · Review your delivery and payment</p>
      {!serviceable&&<div className="banner"><b>{addr?'The selected address is outside the demo delivery area or needs a mapped location.':'Save or select a complete delivery address before placing your order.'}</b><br/><button className="link" onClick={()=>setAddrOpen(true)}>Change delivery address</button></div>}
      <div className="co">
        <div>
          <section className="card">
            <div className="head">
              <h2>Deliver to</h2>
              <button className="link" onClick={() => setAddrOpen(true)}>
                Change
              </button>
            </div>
            {addr ? (
              <div className="opt on" style={{ marginTop: '0.75rem', cursor: 'default' }}>
                <Icon name={addr.label === 'Work' ? 'briefcase' : 'home'} />
                <span className="g">
                  <b>{addr.label}</b>
                  <div className="m">
                    {addr.line}, {locationLabel(addr)}
                  </div>
                </span>
              </div>
            ) : (
              <button className="btn alt" onClick={() => setAddrOpen(true)}>
                Add address
              </button>
            )}
            <div className="lab" style={{ margin: '0.875rem 0 0.5rem' }}>
              Delivery instructions
            </div>
            <div className="seg">
              {INSTRUCTIONS.map((i) => (
                <button key={i} className={`chip${instructions.includes(i) ? ' on' : ''}`} aria-pressed={instructions.includes(i)} onClick={() => setInstructions((x) => (x.includes(i) ? x.filter((y) => y !== i) : [...x, i]))}>
                  {i}
                </button>
              ))}
            </div>
          </section>

          <section className="card" id="schedule">
            <h2>Delivery time</h2>
            <div className="seg" style={{ marginTop: '0.625rem' }}>
              <button className={`chip${mode === 'now' ? ' on' : ''}`} aria-pressed={mode==='now'} onClick={() => setMode('now')}>
                <Icon name="bike" /> Now · {r.eta}–{r.eta + 10} min
              </button>
              <button className={`chip${mode === 'schedule' ? ' on' : ''}`} aria-pressed={mode==='schedule'} onClick={() => setMode('schedule')}>
                <Icon name="calendar" /> Schedule
              </button>
            </div>
            {mode === 'schedule' && (
              <select aria-label="Delivery slot" value={slot} onChange={(e) => setSlot(e.target.value)} style={{ marginTop: '0.75rem' }}>
                {slots().map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </select>
            )}
          </section>

          <section className="card">
            <div className="head">
              <div style={{ display: 'flex', gap: '0.75rem', alignItems: 'center' }}>
                <Img src={r.img} alt={r.name} style={{ width: '3.25rem', height: '3.25rem', borderRadius: '0.875rem', objectFit: 'cover' }} />
                <div>
                  <h2>{r.name}</h2>
                  <div className="m">{r.area}</div>
                </div>
              </div>
              <Link className="link" to={`/r/${r.id}`}>
                Add more
              </Link>
            </div>
            {s.cart.lines.map((l) => (
              <div key={l.key} className="checkout-line">
                <VegMark diet={l.diet} />
                <div className="line-name">
                  <b>{l.name}</b>
                  {l.options.length > 0 && <div className="m">{l.options.join(', ')}</div>}
                </div>
                <span className="stepper" style={{ boxShadow: 'none', minWidth: 'min(100%, 6rem)' }}>
                  <button aria-label={`Remove one ${l.name}`} onClick={() => s.changeQty(l.key, -1)}>
                    −
                  </button>
                  {l.qty}
                  <button aria-label={`Add one ${l.name}`} onClick={() => s.changeQty(l.key, 1)}>
                    +
                  </button>
                </span>
                <b className="line-total">{inr(l.unit * l.qty)}</b>
              </div>
            ))}
            <label className="lab" htmlFor="kitchen-note">Cooking note (optional)</label>
            <textarea id="kitchen-note" rows={2} aria-label="Note for the kitchen" placeholder="Note for the kitchen, e.g. less spicy, allergies" value={note} onChange={(e) => setNote(e.target.value)} style={{ marginTop: '0.625rem' }} />
            {suggestions.length > 0 && (
              <>
                <div className="lab" style={{ margin: '1rem 0 0.5rem' }}>
                  Complete your meal
                </div>
                <div className="seg">
                  {suggestions.map((d) => (
                    <button key={d.id} className="chip" onClick={() => (s.addToCart(r.id, d), toast(`${d.name} added`))}>
                      <VegMark diet={d.diet} /> {d.name} · {inr(d.price)} <Icon name="plus" size={14} />
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>

          <section className="card">
            <h2>Tip your delivery partner</h2>
            <p className="m" style={{ marginTop: '0.25rem' }}>
              100% of the tip goes to them. You can also tip after delivery.
            </p>
            <div className="seg">
              {[0, 20, 30, 50].map((n) => (
                <button key={n} className={`chip${s.tip === n ? ' on' : ''}`} aria-pressed={s.tip===n} onClick={() => {setCustomTip('');s.setTip(n);}}>
                  {n ? inr(n) : 'No tip'}
                </button>
              ))}
              <input type="number" min={0} placeholder="Other" aria-label="Custom tip" value={customTip} onChange={(e) => setCustomTip(e.target.value)} onBlur={() => customTip && s.setTip(Math.max(0, Number.isFinite(+customTip)?+customTip:0))} style={{ width: '6.875rem', borderRadius: '999rem' }} />
            </div>
          </section>

          <section className="card">
            <h2>Pay with</h2>
            {(['UPI', 'Cards', 'Wallet', 'Pay on delivery'] as const).map((g) => (
              <div key={g}>
                <div className="lab" style={{ margin: '0.875rem 0 0.5rem' }}>
                  {g}
                </div>
                {PAYMENT_METHODS.filter((p) => p.group === g).map((p) => (
                  <label key={p.id} className={`opt${payment === p.id ? ' on' : ''}`}>
                    <input type="radio" name="pay" checked={payment === p.id} onChange={() => {setPayment(p.id);setPlaceError('');}} style={{ width: 'auto' }} />
                    <span className="g">
                      {p.label}
                      {p.id === 'wallet' && <span className="m"> · balance {inr(s.wallet)}</span>}
                    </span>
                  </label>
                ))}
              </div>
            ))}
            <p className="m">Payment methods are simulated. No bank or UPI app opens and no real payment is charged.</p>
          </section>
        </div>

        <aside className="checkout-summary">
          <section className="card">
            <h2>Offers</h2>
            {s.coupon ? (
              <div className="opt on" style={{ cursor: 'default' }}>
                <Icon name="ticket" style={{ color: 'var(--acc)' }} />
                <span className="g">
                  <b>{s.coupon} applied</b>
                  <div className="m">You save {inr(bill.discount)}</div>
                </span>
                <button className="link" onClick={() => s.applyCoupon(null)}>
                  Remove
                </button>
              </div>
            ) : (
              <button className="opt" onClick={() => {setCouponError('');setCouponsOpen(true);}}>
                <Icon name="ticket" style={{ color: 'var(--acc)' }} />
                <span className="g">
                  <b>Apply a coupon</b>
                  <div className="m">{COUPONS.length} offers available</div>
                </span>
                <Icon name="chevronR" />
              </button>
            )}
            {!s.member && (
              <Link to="/account#one" className="opt" style={{ textDecoration: 'none' }}>
                <Icon name="crown" style={{ color: 'var(--acc)' }} />
                <span className="g">
                  <b>Free delivery with Swad One</b>
                  <div className="m">{inr(MEMBERSHIP_PRICE)} for 3 months</div>
                </span>
              </Link>
            )}
          </section>

          <section className="card" id="bill-details">
            <h2>Bill details</h2>
            {!bill.deliveryWaived && toFree > 0 && (
              <div className="vegbar" style={{ borderColor: 'var(--acc)', background: 'color-mix(in srgb, var(--acc) 10%, var(--panel))' }}>
                Add {inr(toFree)} more for free delivery
              </div>
            )}
            <div className="billrow">
              <span>Item total</span>
              <span>{inr(bill.items)}</span>
            </div>
            <div className="billrow">
              <span>Delivery fee</span>
              <span>
                {bill.deliveryWaived ? (
                  <>
                    <span className="strike">{inr(bill.delivery)}</span>
                    <span className="free">FREE</span>
                  </>
                ) : (
                  inr(bill.delivery)
                )}
              </span>
            </div>
            <div className="billrow">
              <span>Platform fee</span>
              <span>{inr(bill.platform)}</span>
            </div>
            <div className="billrow">
              <span>Packaging (by kitchen)</span>
              <span>{inr(bill.packaging)}</span>
            </div>
            <div className="billrow">
              <span>GST on food</span>
              <span>{inr(bill.gst)}</span>
            </div>
            {bill.discount > 0 && (
              <div className="billrow free">
                <span>Coupon discount</span>
                <span>− {inr(bill.discount)}</span>
              </div>
            )}
            {bill.tip > 0 && (
              <div className="billrow">
                <span>Delivery partner tip</span>
                <span>{inr(bill.tip)}</span>
              </div>
            )}
            <label className="billrow donation-choice">
              <span className="choice-inline">
                <input type="checkbox" checked={s.donate} onChange={s.toggleDonate} style={{ width: 'auto', marginRight: '0.5rem' }} />
                Donate {inr(DONATION)} (demo)
              </span>
              <span>{bill.donation ? inr(bill.donation) : ''}</span>
            </label>
            <div className="billrow total">
              <span>To pay</span>
              <span>{inr(bill.total)}</span>
            </div>
            {placeError&&<p className="field-error" role="alert">{placeError}</p>}
            <CheckoutAction total={bill.total} label={mode==='schedule'?'Schedule order':t('placeOrder')} onPlace={place} disabled={!serviceable}/>
            <p className="m" style={{ marginBottom: 0 }}>
              Free cancellation within 60 seconds. Review the {r.pureVeg ? '' : 'dish types and '}address before you pay.
            </p>
          </section>
        </aside>
      </div>

      {couponsOpen && (
        <Modal title="Apply a coupon" onClose={() => setCouponsOpen(false)} closeLabel="Close">
          <form
            className="searchrow coupon-form"
            onSubmit={(e) => {
              e.preventDefault();
              apply(code);
            }}
          >
            <input placeholder="Enter coupon code" aria-label="Coupon code" value={code} onChange={(e) => {setCode(e.target.value);setCouponError('');}} style={{ borderRadius: '999rem' }} />
            <button className="btn">Apply</button>
          </form>
          {couponError&&<p className="field-error" role="alert">{couponError}</p>}
          {COUPONS.map((c) => {
            const ok = c.apply(items, isFirstOrder(s)) > 0;
            return (
              <div key={c.code} className="opt" style={{ cursor: 'default', opacity: ok ? 1 : 0.6 }}>
                <span className="g">
                  <b className="coupon" style={{ display: 'inline-block', padding: '0.125rem 0.625rem', marginBottom: '0.375rem' }}>
                    {c.code}
                  </b>
                  <div>
                    <b>{c.title}</b>
                  </div>
                  <div className="m">{c.detail}</div>
                </span>
                <button className="btn sm" disabled={!ok} onClick={() => apply(c.code)}>
                  Apply
                </button>
              </div>
            );
          })}
        </Modal>
      )}
      {addrOpen && <LocationModal onClose={() => setAddrOpen(false)} />}
    </div>
  );
}
