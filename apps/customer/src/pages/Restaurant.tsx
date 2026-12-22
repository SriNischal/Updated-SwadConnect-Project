import { useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Empty, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { REVIEWS, restaurantById } from '../data/catalog';
import { COUPONS } from '../data/content';
import { useCustomer } from '../store/useCustomerStore';
import { Icon } from '../components/Icon';
import { Img } from '../components/Bits';
import { DishRow } from '../components/DishRow';
import { estimatedDistance, restaurantsForLocation } from '../lib/nearby';
import { LocationModal } from '../components/LocationModal';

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
      <Empty style={{ marginTop: '2.5rem' }}>
        Kitchen not found. <Link to="/">Back to home</Link>
      </Empty>
    );

  const sections = [...new Set(dishes.map((d) => d.section))];
  const fav = s.favourites.includes(r.id);

  return (
    <div className="restaurant-page">
      <Link to="/" className="back-link"><Icon name="arrowL"/> All kitchens</Link>
      <div className="rhero">
        <Img src={r.img} alt={r.name} />
      </div>
      <div className="rinfo">

        <div className="head" style={{ alignItems: 'flex-end' }}>
          <div>
            <h1>{r.name}</h1>
            <div className="m" style={{ fontSize: '1.0625rem' }}>
              {r.cuisines.join(' · ')} · {r.area}, {r.city}
            </div>
          </div>
          <div className="seg">
            <button className="pillbtn" aria-pressed={fav} onClick={() => s.toggleFavourite(r.id)}>
              <Icon name="heart" filled={fav} style={{ color: fav ? 'var(--acc)' : undefined }} /> {fav ? 'Saved' : 'Save'}
            </button>
            <button
              className="pillbtn"
              onClick={() => {
                navigator.clipboard?.writeText(location.href).catch(() => {});
                toast('Link copied');
              }}
            >
              <Icon name="share" /> Share
            </button>
          </div>
        </div>
        <div className="seg" style={{ marginTop: '1rem' }}>
          <span className="tag" style={{ background: 'var(--ok)', color: 'var(--onok)', borderColor: 'var(--ok)' }}>
            ★ {r.rating.toFixed(1)} · {r.ratingCount} ratings
          </span>
          <span className="tag">
            <Icon name="clock" /> {r.eta}–{r.eta + 10} min
          </span>
          {nearby&&<span className="tag">{estimatedDistance(nearby)} · est.</span>}
          <span className="tag">{inr(r.costForTwo)} for two</span>
          {r.pureVeg && (
            <span className="tag" style={{ color: 'var(--veg)' }}>
              <Icon name="leaf" /> Pure veg kitchen
            </span>
          )}
          <span className="tag">
            <Icon name="shield" style={{ color: 'var(--ok)' }} /> Sample kitchen
          </span>
        </div>

        <div className="coupons" style={{ marginTop: '1.125rem' }}>
          {r.offer && (
            <div className="coupon">
              <b>{r.offer}</b>
              <div className="m">Auto-applied at this kitchen</div>
            </div>
          )}
          {COUPONS.map((c) => (
            <div className="coupon" key={c.code}>
              <b>{c.title}</b>
              <div className="m">Use {c.code}</div>
            </div>
          ))}
        </div>
      </div>

      {!nearby&&<div className="banner"><b>This restaurant does not deliver to your selected location in the demo.</b><br/><button className="link" onClick={()=>setLocationOpen(true)}>Change delivery location</button></div>}
      <section className="card menu-controls" aria-label="Menu filters">
        <div className="head"><h2>Menu</h2><span className="m">{dishes.length} dishes</span></div>
        <div className="filters">
        <input aria-label="Search the menu" placeholder="Search in menu" value={q} onChange={(e) => setQ(e.target.value)} style={{ maxWidth: '20rem', borderRadius: '999rem' }} />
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
                <h2 style={{ fontSize: '1.375rem', fontFamily: 'var(--serif)' }}>{sec}</h2>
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
            <h2 style={{ fontSize: '1.375rem', fontFamily: 'var(--serif)' }}>What people say</h2>
            {REVIEWS.map((rv) => (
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
      {locationOpen&&<LocationModal onClose={()=>setLocationOpen(false)}/>}
    </div>
  );
}
