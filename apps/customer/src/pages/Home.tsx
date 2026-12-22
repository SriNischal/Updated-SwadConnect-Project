import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Empty, Modal, useToast } from '@swad/ui';
import { CITIES } from '../data/catalog';
import { localFood, localSuggestions, restaurantsForLocation, shownPrice } from '../lib/nearby';
import { CRAVINGS, PROMOS, cravingImg } from '../data/content';
import { img } from '../data/images';
import { useCustomer } from '../store/useCustomerStore';
import { filterKitchens, matchesText, isLive, trackStage, STAGES, type KitchenFilters } from '../store/selectors';
import { useT } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { Img, useTick } from '../components/Bits';
import { MiniCard, RestaurantCard } from '../components/RestaurantCard';
import { SuggestedFoodCard } from '../components/SuggestedFoodCard';
import { LocationModal } from '../components/LocationModal';

const DEFAULT_FILTERS: KitchenFilters = { diet: 'all', pureVeg: false, rated4: false, under30: false, offers: false, protein: false, craving: null, sort: 'distance' };

export default function Home() {
  const s = useCustomer();
  const t = useT();
  const nav = useNavigate();
  const toast = useToast();
  const now = useTick(5000);
  const [q, setQ] = useState('');
  const [loc, setLoc] = useState(false);
  const [group, setGroup] = useState(false);
  const [f, setF] = useState<KitchenFilters>(DEFAULT_FILTERS);
  useEffect(()=>setF(DEFAULT_FILTERS),[s.deliveryLocation]);

  const inCity=restaurantsForLocation(s.deliveryLocation);
  const visibleKitchens=inCity.filter(r=>!s.vegMode||r.menu.some(d=>d.diet==='veg'));
  const kitchens=filterKitchens(inCity,f,s.vegMode);
  const area=s.deliveryLocation.area||s.city;
  const avgRating=visibleKitchens.length?visibleKitchens.reduce((a,r)=>a+r.rating,0)/visibleKitchens.length:0;
  const avgEta=visibleKitchens.length?Math.round(visibleKitchens.reduce((a,r)=>a+r.eta,0)/visibleKitchens.length):0;
  const live=s.orders.find(o=>isLive(o,now));
  const orderedIds=new Set(s.orders.filter(o=>!o.cancelled).map(o=>o.restaurantId));
  const pastRestaurants=visibleKitchens.filter(r=>orderedIds.has(r.id));
  const food=localFood(visibleKitchens,s.vegMode);
  const suggested=localSuggestions(visibleKitchens,s.vegMode);
  const protein=food.filter(({d})=>(d.protein??0)>=25).sort((a,b)=>a.r.distanceKm-b.r.distanceKm||(b.d.protein??0)-(a.d.protein??0)).slice(0,12);
  const budget=food.filter(({d})=>shownPrice(d)<=199&&shownPrice(d)>=99).sort((a,b)=>a.r.distanceKm-b.r.distanceKm||shownPrice(a.d)-shownPrice(b.d)).slice(0,12);
  const popular=[...new Set([...(CITIES.find(c=>c.name===s.city)?.popular??[]).filter(p=>visibleKitchens.some(r=>matchesText(r,p))),...suggested.map(({d})=>d.name)])].slice(0,4);
  const cravings=CRAVINGS.filter(c=>visibleKitchens.some(r=>matchesText(r,c.match)));
  const toggle = (k: keyof KitchenFilters) => setF((x) => ({ ...x, [k]: !x[k] }));

  const search = (term = q) => {
    const v = term.trim();
    if (!v) return;
    s.addRecentSearch(v);
    nav(`/search?q=${encodeURIComponent(v)}`);
  };
  const pickCraving = (m: string | null) => {
    setF((x) => ({ ...x, craving: m }));
    if (m) document.getElementById('kitchens')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="customer-home">
      <div className="home-intro">
      <section className="hero" style={{ backgroundImage: `url(${img('biryaniBowl', 1600)})` }}>
        {/* <button className="pillbtn" onClick={() => setLoc(true)} style={{ background: 'rgba(20,16,14,.6)', color: '#f5efe6', borderColor: 'rgba(255,255,255,.2)' }}>
          <Icon name="pin" style={{ color: 'var(--acc)' }} /> {s.city} <Icon name="chevron" size={14} />
        </button> */}
        <div className="eyebrow">
          {t('namaste')}, {area}
        </div>
        <h2>
          {t('hero1')}
          <br />
          {t('hero2')}
        </h2>
        <p className="lead hero-lead-desktop">{visibleKitchens.length?t('heroSub', { n: visibleKitchens.length, city: area }):'Save your delivery location to discover restaurants when they are available.'}</p>
        <p className="lead hero-lead-mobile">{visibleKitchens.length?t('heroMobileSub', { n: visibleKitchens.length, city: area }):'No kitchens available at this location yet.'}</p>
        {visibleKitchens.length>0&&<div className="seg" style={{ marginTop: '1.5rem' }}>
          <span className="stat">
            <Icon name="star" filled style={{ color: 'var(--acc)' }} /> {avgRating.toFixed(1)} avg kitchen rating
          </span>
          <span className="stat">
            <Icon name="clock" style={{ color: 'var(--acc)' }} /> {avgEta} min average delivery
          </span>
          <span className="stat">
            <Icon name="shield" style={{ color: 'var(--ok)' }} /> Sample kitchens
          </span>
        </div>}
      </section>

      <div className="searchcard">
        <form
          className="searchrow"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            search();
          }}
        >
          <input aria-label="Search dishes or kitchens" placeholder={t('searchPh')} value={q} onChange={(e) => setQ(e.target.value)} />
          <button className="btn lg" style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            {t('findFood')} <Icon name="arrowR" />
          </button>
        </form>
        {popular.length>0&&<div className="popular">
          <span className="eyebrow">{t('popularIn', { city: area })}</span>
          <div className="popular-chips" role="group" aria-label={t('popularIn', { city: area })}>
            {popular.map((p) => (
              <button key={p} className="chip" onClick={() => search(p)}>
                {p}
              </button>
            ))}
          </div>
        </div>}
      </div>
      </div>
      {!s.deliveryLocation.coordinates&&inCity.length>0&&<div className="banner location-estimate">Distances are estimated from the city centre. Choose a mapped area or use GPS for closer results.</div>}
      {inCity.length===0&&<section className="card no-local-restaurants"><h2>No restaurants available in {area} yet</h2><p className="m">You can save this address. The sample catalogue currently has restaurants only in selected areas of Delhi NCR, Hyderabad and Vijayawada.</p><button className="btn" onClick={()=>setLoc(true)}>Change delivery location</button></section>}

      {s.vegMode && (
        <div className="vegbar">
          <Icon name="leaf" style={{ color: 'var(--veg)' }} /> Veg mode is on. Only vegetarian dishes are shown.
          <button className="link" style={{ marginLeft: 'auto' }} onClick={s.toggleVegMode}>
            Turn off
          </button>
        </div>
      )}

      {live && (
        <Link to={`/orders/${live.id}`} className="card" style={{ display: 'flex', alignItems: 'center', gap: '1rem', marginTop: '1.5rem', textDecoration: 'none', borderColor: 'var(--acc)' }}>
          <Icon name="bike" size={28} style={{ color: 'var(--acc)' }} />
          <div style={{ flex: 1 }}>
            <b>
              {live.restaurantName}: {STAGES.find(([k]) => k === trackStage(live, now))?.[1]}
            </b>
            <div className="m">Order #{live.id} · tap to track live</div>
          </div>
          <Icon name="chevronR" />
        </Link>
      )}

      {pastRestaurants.length > 0 && (
        <section className="section">
          <div className="eyebrow">Order again</div>
          <h3 className="big">Your usuals</h3>
          <div className="mini-rail" style={{ marginTop: '1rem' }}>
            {pastRestaurants.map((r) => r && <MiniCard key={r.id} r={r} note="Reorder in one tap from Orders" />)}
          </div>
        </section>
      )}

      {cravings.length>0&&<section className="section">
        <div className="head" style={{ alignItems: 'flex-end' }}>
          <div>
            <div className="eyebrow">Explore by craving</div>
            <h3 className="big">{t('craving')}</h3>
            <p className="lead">Biryani, dosa, chaat, thali and more — from kitchens near you</p>
          </div>
          <button className="pillbtn" onClick={() => pickCraving(null)}>
            <Icon name="leaf" /> Show everything
          </button>
        </div>
        <div className="rail" style={{ marginTop: '1.25rem' }}>
          {cravings.map((c) => (
            <button key={c.label} className={`crave${f.craving === c.match ? ' on' : ''}`} aria-label={c.label} aria-pressed={f.craving === c.match} onClick={() => pickCraving(f.craving === c.match ? null : c.match)}>
              <Img src={cravingImg(c.img)} alt="" />
              {c.label}
            </button>
          ))}
        </div>
      </section>}

      {visibleKitchens.length>0&&<div className="promos" role="region" aria-label="Offers" tabIndex={0}>
        {PROMOS.map((p) => (
          <div key={p.title} className={`promo${'hot' in p ? ' hot' : ''}`}>
            <span className="ib">
              <Icon name={p.icon} size={24} />
            </span>
            <div>
              <b>{p.title}</b>
              <span className="m">{p.sub(s.city)}</span>
            </div>
          </div>
        ))}
      </div>}

      {visibleKitchens.length>0&&<section className="section home-actions-section" aria-label="Ordering options">
        <div className="home-actions">
          <button className="promo" style={{ textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }} onClick={() => setGroup(true)}>
            <span className="ib">
              <Icon name="users" size={24} />
            </span>
            <div>
              <b>Group order</b>
              <span className="m">Share a cart link, everyone adds their own dishes</span>
            </div>
          </button>
          <Link to="/checkout#schedule" className="promo" style={{ textDecoration: 'none' }}>
            <span className="ib">
              <Icon name="calendar" size={24} />
            </span>
            <div>
              <b>Schedule for later</b>
              <span className="m">Pick a slot up to 2 days ahead</span>
            </div>
          </Link>
          <Link to="/account#one" className="promo" style={{ textDecoration: 'none' }}>
            <span className="ib">
              <Icon name="crown" size={24} />
            </span>
            <div>
              <b>{s.member ? 'You are a Swad One member' : 'Join Swad One'}</b>
              <span className="m">Free delivery above ₹149 and extra offers</span>
            </div>
          </Link>
        </div>
      </section>}

      {suggested.length>0&&<section className="section">
        <div className="eyebrow">Near your location</div>
        <h3 className="big">Suggested foods in {area}</h3>
        <div className="mini-rail suggested-food-rail" aria-label="Suggested foods">
          {suggested.map(({d,r})=><SuggestedFoodCard key={d.id} dish={d} restaurant={r} showDistance/>)}
        </div>
      </section>}

      {protein.length > 0 && (
        <section className="section">
          <div className="eyebrow">Eat right</div>
          <h3 className="big">High-protein picks near you</h3>
          <p className="lead">25 g or more protein per serving, with calories shown up front</p>
          <div className="mini-rail suggested-food-rail" aria-label="High-protein picks">
            {protein.map(({ d, r }) => (
              <SuggestedFoodCard key={d.id} dish={d} restaurant={r} protein showDistance />
            ))}
          </div>
        </section>
      )}

      {budget.length > 0 && (
        <section className="section">
          <div className="eyebrow">Pocket friendly</div>
          <h3 className="big">Meals under ₹199</h3>
          <div className="mini-rail suggested-food-rail" aria-label="Meals under ₹199">
            {budget.map(({ d, r }) => (
              <SuggestedFoodCard key={d.id} dish={d} restaurant={r} showDistance />
            ))}
          </div>
        </section>
      )}

      {inCity.length>0&&<section className="section" id="kitchens">
        <div className="eyebrow">Kitchens</div>
        <h3 className="big">{f.craving ? `${f.craving.replace(/\b\w/g, (c) => c.toUpperCase())} in ${area}` : `Restaurants near ${area}`}</h3>
        <p className="lead">
          {kitchens.length} kitchen{kitchens.length === 1 ? '' : 's'} near {area} · estimated distances
        </p>
        <div className="filters">
          <div className="seggroup" role="group" aria-label="Diet">
            <button className={`chip${f.diet === 'all' ? ' on' : ''}`} onClick={() => setF({ ...f, diet: 'all' })}>
              All
            </button>
            <button className={`chip${f.diet === 'veg' ? ' on' : ''}`} onClick={() => setF({ ...f, diet: 'veg' })}>
              <Icon name="leaf" /> Veg
            </button>
            <button className={`chip${f.diet === 'egg' ? ' on' : ''}`} onClick={() => setF({ ...f, diet: 'egg' })}>
              <Icon name="egg" /> Egg
            </button>
          </div>
          {(
            [
              ['pureVeg', 'leaf', 'Pure veg'],
              ['rated4', 'star', 'Rated 4.0+'],
              ['under30', 'timer', 'Under 30 min'],
              ['offers', 'percent', 'Great offers'],
              ['protein', 'dumbbell', 'High protein'],
            ] as const
          ).map(([k, icon, l]) => (
            <button key={k} className={`chip${f[k] ? ' on' : ''}`} aria-pressed={f[k]} onClick={() => toggle(k)}>
              <Icon name={icon} /> {l}
            </button>
          ))}
          <select aria-label="Sort kitchens" value={f.sort} onChange={(e) => setF({ ...f, sort: e.target.value as KitchenFilters['sort'] })}>
            <option value="distance">Nearest first</option>
            <option value="recommended">Recommended</option>
            <option value="rating">Rating: high to low</option>
            <option value="time">Delivery time</option>
            <option value="costLow">Cost: low to high</option>
            <option value="costHigh">Cost: high to low</option>
          </select>
        </div>
        {kitchens.length ? (
          <div className="rcard-grid">
            {kitchens.map((r) => <RestaurantCard key={r.id} r={r} />)}
          </div>
        ) : (
          <Empty>
            No kitchens match these filters.{' '}
            <button className="link" onClick={() => setF(DEFAULT_FILTERS)}>
              Clear filters
            </button>
          </Empty>
        )}
      </section>}

      {loc && <LocationModal onClose={() => setLoc(false)} />}
      {group && (
        <Modal
          title="Start a group order"
          onClose={() => setGroup(false)}
          closeLabel="Close"
          actions={
            <button
              className="btn"
              onClick={() => {
                navigator.clipboard?.writeText(`${location.origin}/group/DEMO42`).catch(() => {});
                toast('Group link copied');
                setGroup(false);
              }}
            >
              Copy invite link
            </button>
          }
        >
          <p className="m">
            Pick a kitchen, share the link on WhatsApp, and friends add their own dishes to one cart. You pay once, or split the bill. Hide prices from guests when you are treating them.
          </p>
          <div className="opt">
            <Icon name="share" />
            <span className="g">
              {location.origin}/group/DEMO42
            </span>
          </div>
          <p className="m">Demo only. Shared carts need the backend (see docs/customer-feature-analysis.md).</p>
        </Modal>
      )}
    </div>
  );
}
