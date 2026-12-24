import { CONNECTED, connected } from '../services/connected';
import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Empty, Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { REVIEWS, restaurantById } from '../data/catalog';
import { COUPONS } from '../data/content';
import { useCustomer } from '../store/useCustomerStore';
import { Icon } from '../components/Icon';
import { Img, PhotoLabel } from '../components/Bits';
import { DishRow } from '../components/DishRow';
import { estimatedDistance, restaurantsForLocation } from '../lib/nearby';
import { LocationModal } from '../components/LocationModal';
import { CustomerEmpty, SectionHeading } from '../components/CustomerUI';

export default function RestaurantPage() {
  const { id = '' } = useParams();
  const r = restaurantById(id);
  const s = useCustomer();
  const toast = useToast();
  const [q, setQ] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [best, setBest] = useState(false);
  const [protein, setProtein] = useState(false);
  const [locationOpen,setLocationOpen]=useState(false);
  const [offersOpen,setOffersOpen]=useState(false);
  const nearby=restaurantsForLocation(s.deliveryLocation).find(k=>k.id===id);

  const dishes = useMemo(
    () =>
      (r?.menu ?? []).filter(
        (d) =>
          (!(vegOnly || s.vegMode) || d.diet === 'veg') &&
          (!best || d.bestseller) &&
          (!protein || (d.protein ?? 0) >= 20) &&
          (!q || d.name.toLowerCase().includes(q.toLowerCase()) || d.desc.toLowerCase().includes(q.toLowerCase())),
      ),
    [r, vegOnly, s.vegMode, best, protein, q],
  );

  if (!r)
    return (
      <CustomerEmpty icon="bag" title="Restaurant not found" action={<Link to="/" className="btn">Back to home</Link>}/>
    );

  const sections = [...new Set(dishes.map((d) => d.section))];
  const fav = s.favourites.includes(r.id);

  return (
    <div className="restaurant-page">
      <Link to="/" className="back-link"><Icon name="arrowL"/> All restaurants</Link>
      <div className="rhero"><Img src={r.img} alt={r.name} priority/><PhotoLabel source={r.imageSource} overlay/></div>
      <div className="rinfo">
        <div className="restaurant-detail-title">
          <div className="restaurant-brand-title">{r.logo&&<Img src={r.logo} alt="" className="restaurant-brand-logo"/>}<div><h1>{r.name}</h1><p className="m restaurant-detail-cuisine">{r.cuisines.join(' · ')} · {r.area}, {r.city}</p></div></div>
          <div className="restaurant-detail-actions">
            <button className="pillbtn" aria-pressed={fav} aria-label={fav?'Remove restaurant from favourites':'Save restaurant to favourites'} onClick={()=>s.toggleFavourite(r.id)}><Icon name="heart" filled={fav} style={{color:fav?'var(--acct)':undefined}}/></button>
            <button className="pillbtn" aria-label="Share restaurant" onClick={()=>{navigator.clipboard?.writeText(location.href).then(()=>toast('Link copied')).catch(()=>toast('Could not copy the link'));}}><Icon name="share"/></button>
          </div>
        </div>
        <div className="restaurant-service-grid">
          <div><span className="rating-score"><Icon name="star" filled/> {r.rating.toFixed(1)}</span><small>{r.ratingCount} ratings</small></div>
          <div><b><Icon name="clock"/> {r.eta}–{r.eta + 10} min</b><small>Est. delivery</small></div>
          {nearby&&<div><b><Icon name="pin"/> {estimatedDistance(nearby)}</b><small>Est. distance</small></div>}
          <div><b>{inr(r.costForTwo)}</b><small>For two</small></div>
        </div>
        <div className="restaurant-attributes">
          {r.pureVeg&&<span className="tag"><Icon name="leaf"/> Pure veg kitchen</span>}
          <span className="m"><Icon name="shield"/> {CONNECTED?'Approved kitchen':'Sample kitchen'}</span>
        </div>
        <button type="button" className="restaurant-offers" onClick={()=>setOffersOpen(true)} aria-haspopup="dialog">
          <span className="section-icon"><Icon name="ticket"/></span><span className="g"><b>{r.offer||'Offers and coupons'}</b><small>{COUPONS.length} checkout coupons · View all offers</small></span><Icon name="chevronR"/>
        </button>
      </div>

      {!nearby&&<div className="banner"><b>This restaurant does not deliver to your selected location.</b><br/><button className="link" onClick={()=>setLocationOpen(true)}>Change delivery location</button></div>}
      <section className="card menu-controls" aria-label="Menu filters">
        <SectionHeading title="Menu" icon="bag" actions={<span className="m">{dishes.length} dishes</span>}/>
        <div className="filters">
        <div className="menu-search"><Icon name="search"/><input aria-label="Search the menu" placeholder="Search this restaurant’s menu" value={q} onChange={e=>setQ(e.target.value)}/>{q&&<button className="search-reset" aria-label="Clear menu search" onClick={()=>setQ("")}><Icon name="x"/></button>}</div>
        {!r.pureVeg && (
          <button className={`chip${vegOnly || s.vegMode ? ' on green' : ''}`} aria-pressed={vegOnly || s.vegMode} onClick={() => setVegOnly(!vegOnly)} disabled={s.vegMode}>
            <Icon name="leaf" /> Veg only
          </button>
        )}
        <button className={`chip${best ? ' on' : ''}`} aria-pressed={best} onClick={() => setBest(!best)}>
          <Icon name="star" /> Bestsellers
        </button>
        <button className={`chip${protein ? ' on' : ''}`} aria-pressed={protein} onClick={() => setProtein(!protein)}>
          <Icon name="dumbbell" /> 20 g+ protein
        </button>
        </div>
        {(q || vegOnly || best || protein) && <button className="link" onClick={()=>{setQ('');setVegOnly(false);setBest(false);setProtein(false);}}>Clear menu filters</button>}
      </section>

      <div className="menu-jump"><label className="lab" htmlFor="menu-jump-select">Jump to section</label><select id="menu-jump-select" aria-label="Jump to menu section" value="" onChange={e=>{if(e.target.value)document.getElementById(e.target.value)?.scrollIntoView({block:'start',behavior:'auto'});}}><option value="">Choose a menu section</option>{sections.map(sec=><option value={'sec-'+sec} key={sec}>{sec} ({dishes.filter(d=>d.section===sec).length})</option>)}<option value="reviews">Reviews</option></select></div>
      <div className="menu-layout">
        <nav className="menu-nav" aria-label="Menu sections">
          {sections.map((sec) => (
            <a key={sec} href={`#sec-${sec}`}>
              {sec} <span className="m">({dishes.filter((d) => d.section === sec).length})</span>
            </a>
          ))}
          <a href="#reviews">Reviews</a>
        </nav>
        <div>
          {sections.length ? (
            sections.map((sec) => (
              <section key={sec} id={`sec-${sec}`} className="card menu-section">
                <SectionHeading title={sec} actions={<span className="m">{dishes.filter(d=>d.section===sec).length} dishes</span>}/>
                <div className="dish-grid">{dishes
                  .filter((d) => d.section === sec)
                  .map((d) => (
                    <DishRow key={d.id} dish={d} r={r} available={!!nearby} />
                  ))}</div>
              </section>
            ))
          ) : (
            <Empty>No dishes match. <button className="link" onClick={()=>{setQ('');setVegOnly(false);setBest(false);setProtein(false);}}>Clear filters</button></Empty>
          )}
          <section id="reviews" className="card menu-section">
            <SectionHeading title="What people say" icon="star"/>
            {(CONNECTED?r.reviews??[]:REVIEWS).map((rv) => (
              <div key={rv.name} style={{ padding: '0.875rem 0', borderTop: '1px solid var(--line)' }}>
                <b>{rv.name}</b> <span style={{ color: '#f5b301' }}>{'★'.repeat(rv.stars)}</span> <span className="m">· {rv.when}</span>
                <p style={{ margin: '0.375rem 0 0' }}>{rv.text}</p>
              </div>
            ))}
          </section>
          <p className="m">
            Menu prices are set by the kitchen. Packaging and GST appear in your bill. Allergen info: ask the kitchen in the cooking note at checkout.
          </p>
        </div>
      </div>
      {offersOpen&&<Modal title="Restaurant offers" onClose={()=>setOffersOpen(false)} closeLabel="Close">
        <div className="restaurant-offers-list">
          {r.offer&&<div className="offer-detail"><Icon name="ticket"/><div><b>{r.offer}</b><p className="m">{CONNECTED?"Eligible restaurant discounts are calculated by the server at checkout.":"Restaurant promotion in the demo catalogue. Checkout totals are calculated using eligible coupon codes."}</p></div></div>}
          {COUPONS.filter(c=>!CONNECTED||c.code!=="UPI25").map(c=><div className="offer-detail" key={c.code}><Icon name="ticket"/><div><b>{c.title}</b><p className="m">{c.detail}</p><span className="offer-code">{c.code}</span></div></div>)}
        </div></Modal>}
      {locationOpen&&<LocationModal onClose={()=>setLocationOpen(false)}/>}
    </div>
  );
}
