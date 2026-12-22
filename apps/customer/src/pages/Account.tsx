import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DisplaySettings, Empty, Switch, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { RESTAURANTS } from '../data/catalog';
import { MEMBERSHIP_PRICE } from '../data/content';
import { useCustomer } from '../store/useCustomerStore';
import { LANGS } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { MiniCard } from '../components/RestaurantCard';
import { SuggestedFoodCard } from '../components/SuggestedFoodCard';
import { favouriteDishKey, restaurantsForLocation } from '../lib/nearby';
import { locationLabel } from '../data/locations';
import { LocationModal } from '../components/LocationModal';

export default function Account() {
  const s = useCustomer();
  const toast = useToast();
  const [addr, setAddr] = useState(false);
  const [display,setDisplay]=useState(false);
  const nearby=restaurantsForLocation(s.deliveryLocation);
  const availableIds=new Set(nearby.map(r=>r.id));
  const favs = RESTAURANTS.filter((r) => s.favourites.includes(r.id));
  const favDishes=RESTAURANTS.flatMap(r=>r.menu.filter(d=>s.favouriteDishes.includes(favouriteDishKey(r.id,d.id))).map(d=>({r,d})));
  const orders = s.orders.filter((o) => !o.cancelled);
  const saved = orders.reduce((a, o) => a + o.bill.discount + (o.bill.deliveryWaived ? o.bill.delivery : 0), 0);

  return (
    <div className="account-page">
      <div className="card account-profile">
        <div className="avatar" style={{ width: '4.5rem', height: '4.5rem', fontSize: '1.75rem', display: 'grid', placeItems: 'center' }}>
          {s.name.charAt(0)}
        </div>
        <div className="profile-copy">
          <h1 className="page-title">{s.name}</h1>
          <div className="m">
            {s.phone || 'Demo account'} · {s.member ? 'Swad One member' : 'Free account'}
          </div>
        </div>
        <div className="seg">
          <span className="tag">{orders.length} order{orders.length === 1 ? '' : 's'}</span>
          <span className="tag" style={{ color: 'var(--ok)' }}>
            {inr(saved)} saved
          </span>
        </div>
      </div>

      <nav className="account-quicklinks" aria-label="Account shortcuts"><a href="#favourites"><Icon name="heart"/> Favourites</a><a href="#addresses"><Icon name="bookmark"/> Addresses</a><Link to="/orders"><Icon name="bag"/> Orders</Link><Link to="/help"><Icon name="help"/> Help</Link></nav>
      <div className="split">
        <section className="card" id="one" style={{ scrollMarginTop: 90, borderColor: s.member ? 'var(--acc)' : undefined }}>
          <div className="head">
            <h2 style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
              <Icon name="crown" style={{ color: 'var(--acc)' }} /> Swad One
            </h2>
            {s.member && <span className="tag" style={{ color: 'var(--ok)' }}>Active</span>}
          </div>
          <ul className="m" style={{ lineHeight: 1.9, paddingLeft: '1.125rem' }}>
            <li>Free delivery on orders above ₹149</li>
            <li>Up to 30% extra off at partner kitchens</li>
            <li>No surge fee in rain or late at night</li>
            <li>Priority support</li>
          </ul>
          {!s.member && (
            <button className="btn" onClick={() => (s.joinMembership(), toast('Welcome to Swad One!'))}>
              Join for {inr(MEMBERSHIP_PRICE)} / 3 months
            </button>
          )}
        </section>

        <section className="card">
          <h2 style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Icon name="wallet" style={{ color: 'var(--acc)' }} /> Swad Money
          </h2>
          <div className="big" style={{ fontSize: '2.125rem' }}>
            {inr(s.wallet)}
          </div>
          <p className="m">Refunds land here instantly. Use it at checkout.</p>
          <div className="seg">
            {[100, 250, 500].map((n) => (
              <button key={n} className="chip" onClick={() => (s.addMoney(n), toast(`${inr(n)} added (demo)`))}>
                + {inr(n)}
              </button>
            ))}
          </div>
        </section>
      </div>

      <section className="card" id="favourites" style={{ scrollMarginTop: 90 }}>
        <h2><Icon name="heart"/> My favourites</h2>
        <h3>Favourite restaurants ({favs.length})</h3>
        {favs.length ? (
          <div className="food-grid">
            {favs.map((r) => (
              <MiniCard key={r.id} r={r} note={r.city} available={availableIds.has(r.id)} />
            ))}
          </div>
        ) : (
          <Empty>Tap the heart on any kitchen to save it here.</Empty>
        )}
        <h3 style={{marginTop:'1rem'}}>Favourite dishes ({favDishes.length})</h3>
        {favDishes.length?(
          <div className="food-grid">
            {favDishes.map(({r,d})=><SuggestedFoodCard key={favouriteDishKey(r.id,d.id)} dish={d} restaurant={r} protein={d.protein!=null} available={availableIds.has(r.id)}/>)}
          </div>
        ):<Empty>Tap a heart on a dish to save it here.</Empty>}
      </section>

      <div className="split" >
        <section className="card" id="addresses">
          <div className="head">
            <h2><Icon name="bookmark"/> Saved addresses</h2>
            <button className="link" onClick={() => setAddr(true)}>
              + Add
            </button>
          </div>
          {!s.addresses.length&&<Empty>No saved addresses. Add one to order food.</Empty>}
          {s.addresses.map((a) => (
            <div key={a.id} className={`address-card${s.addressId===a.id?" selected":""}`}>
              <Icon name={a.label === 'Work' ? 'briefcase' : a.label === 'Home' ? 'home' : 'pin'} />
              <div className="g">
                <b>{a.label}</b>
                <div className="m">
                  {a.line}, {locationLabel(a)}
                </div>
              </div>
              <div className="seg address-actions">
                {s.addressId===a.id?<span className="tag" style={{color:'var(--ok)'}}><Icon name="check"/> Selected</span>:<button className="btn alt sm" onClick={()=>{s.selectAddress(a.id);toast('Delivery address selected');}}>Deliver here</button>}
                <button className="link" style={{color:'var(--bad)'}} aria-label={`Remove ${a.label} address`} onClick={()=>s.removeAddress(a.id)}>Remove</button>
              </div>
            </div>
          ))}
        </section>

        <section className="card" id="preferences">
          <h2>Preferences</h2>
          <div className="row"><span className="g"><b>Display size</b><div className="m">Adjust text and controls</div></span><button className="btn alt" onClick={()=>setDisplay(true)}>Adjust</button></div>
          <div className="row">
            <span className="g">
              <b>Veg mode</b>
              <div className="m">Hide non-veg and egg dishes everywhere</div>
            </span>
            <Switch checked={s.vegMode} label="Veg mode" onChange={s.toggleVegMode} />
          </div>
          <div className="row">
            <span className="g">
              <b>Dark theme</b>
            </span>
            <Switch checked={s.theme === 'dark'} label="Dark theme" onChange={s.toggleTheme} />
          </div>
          <div className="row">
            <span className="g">
              <b>Language</b>
            </span>
            <select aria-label="Language" value={s.lang} onChange={(e) => s.setLang(e.target.value as typeof s.lang)} style={{ width: 'auto' }}>
              {LANGS.map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </select>
          </div>
        </section>
      </div>

      <section className="card">
        <h2 style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <Icon name="gift" style={{ color: 'var(--acc)' }} /> Refer a friend
        </h2>
        <p className="m">They get 50% off their first order and you get ₹100 in Swad Money when they order.</p>
        <div className="seg">
          <span className="coupon" style={{ fontWeight: 800 }}>
            {s.name.toUpperCase().slice(0, 6)}100
          </span>
          <button
            className="btn alt"
            onClick={() => {
              navigator.clipboard?.writeText(`${s.name.toUpperCase().slice(0, 6)}100`).catch(() => {});
              toast('Referral code copied');
            }}
          >
            Copy code
          </button>
        </div>
      </section>
      {display&&<DisplaySettings onClose={()=>setDisplay(false)}/>}
      {addr && <LocationModal startAdding onClose={() => setAddr(false)} />}
    </div>
  );
}
