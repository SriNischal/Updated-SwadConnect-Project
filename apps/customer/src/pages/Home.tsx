import { CONNECTED, connected } from '../services/connected';
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Empty, Modal, useToast } from '@swad/ui';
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

function FoodCollection({ id, title, description, children }: {id:string;title:string;description?:string;children:ReactNode[]}) {
  const [expanded,setExpanded]=useState(false);
  const visible=expanded?children:children.slice(0,4);
  return <section id={id} className="section food-collection">
    <div className="head"><div><h3 className="big">{title}</h3>{description&&<p className="lead">{description}</p>}</div>
      {children.length>4&&<button className="link" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>{expanded?'Show less':'See all'} <Icon name={expanded?'chevron':'arrowR'}/></button>}
    </div>
    <div className="food-grid" aria-label={title}>{visible}</div>
  </section>;
}

export default function Home() {
  const s = useCustomer();
  const t = useT();
  const toast = useToast();
  const now = useTick(5000);
  const [loc, setLoc] = useState(false);
  const [group, setGroup] = useState(false);
  const [offerIndex, setOfferIndex] = useState(1);
  const [allCuisines, setAllCuisines] = useState(false);
  const [allRestaurants, setAllRestaurants] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [f, setF] = useState<KitchenFilters>(DEFAULT_FILTERS);
  useEffect(()=>{setF(DEFAULT_FILTERS);setAllRestaurants(false);setAllCuisines(false);},[s.deliveryLocation]);

  const inCity=restaurantsForLocation(s.deliveryLocation);
  const visibleKitchens=inCity.filter(r=>!s.vegMode||r.menu.some(d=>d.diet==='veg'));
  const kitchens=filterKitchens(inCity,f,s.vegMode);
  const area=s.deliveryLocation.area||s.city;
  const live=s.orders.find(o=>isLive(o,now));
  const orderedIds=new Set(CONNECTED?(s.pastRestaurantIds??[]):s.orders.filter(o=>!o.cancelled).map(o=>o.restaurantId));
  const pastRestaurants=visibleKitchens.filter(r=>orderedIds.has(r.id));
  const food=localFood(visibleKitchens,s.vegMode);
  const pref=CONNECTED?s.foodPreference:null;
  const preferredScore=(d:import('../types').Dish)=>Number(!!pref&&shownPrice(d)<=pref.budget)+2*Number(!!pref&&(pref.diet==='Vegetarian'&&d.diet==='veg'||pref.diet==='Egg allowed'&&d.diet!=='nonveg'||pref.diet==='High protein'&&(d.protein??0)>=20));
  const suggested= pref ? localFood(visibleKitchens,s.vegMode).slice().sort((a,b)=>preferredScore(b.d)-preferredScore(a.d)||Number(!!b.d.bestseller)-Number(!!a.d.bestseller)||a.r.distanceKm-b.r.distanceKm).slice(0,12):localSuggestions(visibleKitchens,s.vegMode);
  const protein=food.filter(({d})=>(d.protein??0)>=25).sort((a,b)=>a.r.distanceKm-b.r.distanceKm||(b.d.protein??0)-(a.d.protein??0)).slice(0,12);
  const budget=food.filter(({d})=>shownPrice(d)<=199&&shownPrice(d)>=99).sort((a,b)=>a.r.distanceKm-b.r.distanceKm||shownPrice(a.d)-shownPrice(b.d)).slice(0,12);
  const cravings=CRAVINGS.filter(c=>visibleKitchens.some(r=>matchesText(r,c.match))&&(!s.vegMode||c.match!=='butter chicken'));
  const toggle = (k: keyof KitchenFilters) => setF((x) => ({ ...x, [k]: !x[k] }));
  const promo = PROMOS[offerIndex];
  const offerImages = s.vegMode?(['vegBiryani','thali','southPlatter'] as const):(['biryaniBowl','biryaniServe','southPlatter'] as const);
  const activeFilters=Number(f.diet!=='all')+[f.pureVeg,f.rated4,f.under30,f.offers,f.protein,!!f.craving].filter(Boolean).length;

  const pickCraving = (m: string | null) => {
    setF((x) => ({ ...x, craving: m }));
    if (m) document.getElementById('kitchens')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="customer-home">
      <section className="discovery-start" aria-label="Food discovery">
        <div className="welcome-line"><h1><span className="home-brandmark" aria-hidden="true"><Icon name="flame" filled/></span>{t('namaste')}, {s.name.split(' ')[0] || area}!</h1><button className="quick-veg" aria-pressed={s.vegMode} onClick={s.toggleVegMode}><Icon name="leaf"/><span>Veg mode</span><span className={`veg-switch ${s.vegMode?'enabled':''}`} aria-hidden="true"/></button></div>
      </section>
      {visibleKitchens.length>0&&<section className="offer-deck" aria-label="Offers">
        <div className={`featured-offer offer-tone-${offerIndex}`}>
          <a href="#kitchens" className="featured-offer-copy">
            <span className="offer-kicker"><Icon name={promo.icon}/>{offerIndex===1?'Welcome offer':'SwadConnect offers'}</span>
            <h2>{promo.title}</h2>
            <p>{promo.sub(s.city)}</p>
            <span className="offer-cta">Explore restaurants <Icon name="arrowR"/></span>
          </a>
          <div className="offer-photo"><Img src={img(offerImages[offerIndex],800)} alt="" priority/>
        <div className="offer-controls" aria-label="Browse offers">
          <button type="button" className="offer-arrow" aria-label="Previous offer" onClick={()=>setOfferIndex((offerIndex+PROMOS.length-1)%PROMOS.length)}><Icon name="arrowL"/></button>
          <span className="offer-position" aria-live="polite">Offer {offerIndex+1} of {PROMOS.length}</span>
          <button type="button" className="offer-arrow" aria-label="Next offer" onClick={()=>setOfferIndex((offerIndex+1)%PROMOS.length)}><Icon name="arrowR"/></button>
        </div></div>
        </div>
      </section>}
      {inCity.length===0&&<section className="card no-local-restaurants"><h2>No restaurants available in {area} yet</h2><p className="m">You can save this address. {CONNECTED?'Approved kitchens appear here when they are accepting orders in your delivery area.':'The sample catalogue currently has restaurants only in selected areas of Delhi NCR, Hyderabad and Vijayawada.'}</p><button className="btn" onClick={()=>setLoc(true)}>Change delivery location</button></section>}

      {s.vegMode && (
        <div className="vegbar">
          <Icon name="leaf" style={{ color: 'var(--veg)' }} /> Veg mode is on. Only vegetarian dishes are shown.
          <button className="link" style={{ marginLeft: 'auto' }} onClick={s.toggleVegMode}>
            Turn off
          </button>
        </div>
      )}

      {live && (
        <Link to={`/orders/${live.id}`} className="card live-order">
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

      {cravings.length>0&&<section className="section cuisine-section">
        <div className="head"><h3 className="big">{t('craving')}</h3>{cravings.length>4&&<button className="link cuisine-more" aria-expanded={allCuisines} onClick={()=>setAllCuisines(!allCuisines)}>{allCuisines?'Show less':'See all'} <Icon name={allCuisines?'chevron':'arrowR'}/></button>}</div>
        <div className={`cuisine-grid ${allCuisines?'expanded':''}`}>
          {cravings.map(c=><button key={c.label} className={`crave${f.craving===c.match?' on':''}`} aria-label={c.label} aria-pressed={f.craving===c.match} onClick={()=>pickCraving(f.craving===c.match?null:c.match)}><Img src={cravingImg(s.vegMode?(c.match==='biryani'?'vegBiryani':c.match==='north indian'?'paneerButter':c.match==='high protein'?'paneerPlatter':c.img):c.img)} alt=""/><span>{c.label}</span></button>)}
        </div>
        {f.craving&&<button className="link" onClick={()=>pickCraving(null)}>Show everything</button>}
      </section>}

      {visibleKitchens.length>0&&<nav className="collection-shortcuts premium-collections" aria-label="Food collections">
        {suggested.length>0&&<a href="#suggested"><Img src={suggested.find(({d})=>d.img)?.d.img} alt=""/><span><Icon name="sparkle"/> For you</span></a>}
        {budget.length>0&&<a href="#value"><Img src={budget.find(({d})=>d.img)?.d.img} alt=""/><span><Icon name="rupee"/> Under ₹199</span></a>}
        {protein.length>0&&<a href="#protein"><Img src={protein.find(({d})=>d.img)?.d.img} alt=""/><span><Icon name="dumbbell"/> High protein</span></a>}
      </nav>}

      {inCity.length>0&&<section className="section restaurants-section" id="kitchens">
        <div className="head restaurants-head">
          <div><h3 className="big">{f.craving ? `${f.craving.replace(/\b\w/g, c=>c.toUpperCase())} in ${area}` : `Restaurants near ${area}`}</h3><p className="lead">{kitchens.length} restaurants · {s.deliveryLocation.coordinates?'Estimated distance':'City-centre estimates'}</p></div>
          <button className="btn alt filter-trigger" aria-haspopup="dialog" onClick={()=>setFiltersOpen(true)}><Icon name="sliders"/> Filters{activeFilters>0&&<span className="active-count">{activeFilters}</span>}</button>
        </div>
        <div className="quick-filters">
          <button aria-pressed={f.rated4} className={`chip${f.rated4?' on':''}`} onClick={()=>toggle('rated4')}><Icon name="star"/> Rated 4.0+</button>
          <button aria-pressed={f.under30} className={`chip${f.under30?' on':''}`} onClick={()=>toggle('under30')}><Icon name="timer"/> Under 30 min</button>
          <button aria-pressed={f.offers} className={`chip quick-offers${f.offers?' on':''}`} onClick={()=>toggle('offers')}><Icon name="percent"/> Offers</button>
          <label className="sort-inline"><Icon name="sort"/><select aria-label="Sort kitchens" value={f.sort} onChange={e=>setF({...f,sort:e.target.value as KitchenFilters['sort']})}><option value="distance">Nearest first</option><option value="recommended">Recommended</option><option value="rating">Rating: high to low</option><option value="time">Delivery time</option><option value="costLow">Cost: low to high</option><option value="costHigh">Cost: high to low</option></select></label>
          {activeFilters>0&&<button className="link" onClick={()=>setF(DEFAULT_FILTERS)}>Reset filters</button>}
        </div>
        {kitchens.length ? <>
          <div className={`rcard-grid home-restaurants ${allRestaurants?'expanded':''}`}>{kitchens.map(r=><RestaurantCard key={r.id} r={r}/>)}</div>
          {kitchens.length>4&&<button className="btn alt all-restaurants" aria-expanded={allRestaurants} onClick={()=>setAllRestaurants(!allRestaurants)}>{allRestaurants?'Show fewer restaurants':`View all ${kitchens.length} restaurants`} <Icon name={allRestaurants?'chevron':'arrowR'}/></button>}
        </> : <Empty>No kitchens match these filters. <button className="link" onClick={()=>setF(DEFAULT_FILTERS)}>Clear filters</button></Empty>}
        {!s.deliveryLocation.coordinates&&<p className="distance-note"><Icon name="pin"/> Distances are estimated from the city centre. Choose a mapped area or use GPS for closer results.</p>}
      </section>}

      {pastRestaurants.length>0&&<section className="section"><h3 className="big">Order again</h3><div className="food-grid">{pastRestaurants.map(r=><MiniCard key={r.id} r={r} note="Reorder from Orders"/>)}</div></section>}
      {suggested.length>0&&<FoodCollection id="suggested" key={`suggested-${area}`} title="Picked for you" description={`Popular dishes from restaurants near ${area}`}>{suggested.map(({d,r})=><SuggestedFoodCard key={d.id} dish={d} restaurant={r} showDistance/>)}</FoodCollection>}
      {budget.length>0&&<FoodCollection id="value" key={`budget-${area}`} title="Meals under ₹199">{budget.map(({d,r})=><SuggestedFoodCard key={d.id} dish={d} restaurant={r} showDistance/>)}</FoodCollection>}
      {protein.length>0&&<FoodCollection id="protein" key={`protein-${area}`} title="High-protein picks near you" description="25 g or more protein per serving">{protein.map(({d,r})=><SuggestedFoodCard key={d.id} dish={d} restaurant={r} protein showDistance/>)}</FoodCollection>}

      {visibleKitchens.length>0&&<section className="section home-actions-section" aria-label="Ordering options">
        <h3 className="big">More ways to order</h3>
        <div className="home-actions">
          {CONNECTED?<Link to="/account/services/group" className="promo"><span className="ib"><Icon name="users"/></span><div><b>Group order</b><span className="m">Share a cart with friends</span></div><Icon name="chevronR"/></Link>:<button className="promo" onClick={()=>setGroup(true)}><span className="ib"><Icon name="users"/></span><div><b>Group order</b><span className="m">Share a cart with friends</span></div><Icon name="chevronR"/></button>}
          <Link to={s.cart.lines.length?'/checkout#schedule':'/#kitchens'} className="promo"><span className="ib"><Icon name="calendar"/></span><div><b>Schedule for later</b><span className="m">{s.cart.lines.length?'Choose your delivery slot':'Choose dishes, then schedule'}</span></div><Icon name="chevronR"/></Link>
          <Link to="/account#one" className="promo"><span className="ib"><Icon name="crown"/></span><div><b>{s.member?'Swad One membership':'Join Swad One'}</b><span className="m">Free delivery above ₹149 and extra offers</span></div><Icon name="chevronR"/></Link>
        </div>
      </section>}

      {filtersOpen&&<Modal title="Filter restaurants" onClose={()=>setFiltersOpen(false)} closeLabel="Close" actions={<><button className="btn alt" onClick={()=>setF(DEFAULT_FILTERS)}>Reset filters</button><button className="btn" onClick={()=>setFiltersOpen(false)}>Show {kitchens.length} restaurants</button></>}>
        <div className="filter-modal">
          <fieldset><legend>Diet</legend><div className="seggroup" role="group" aria-label="Diet">{(['all','veg','egg'] as const).map(d=><button key={d} className={`chip${f.diet===d?' on':''}`} aria-pressed={f.diet===d} onClick={()=>setF({...f,diet:d})}>{d==='all'?'All':d==='veg'?'Veg':'Egg'}</button>)}</div></fieldset>
          <fieldset><legend>Preferences</legend>{([['pureVeg','Pure veg'],['rated4','Rated 4.0+'],['under30','Under 30 min'],['offers','Great offers'],['protein','High protein']] as const).map(([key,label])=><label className="opt" key={key}><input type="checkbox" checked={f[key]} onChange={()=>toggle(key)}/><span>{label}</span></label>)}</fieldset>
          {f.craving&&<button className="link" onClick={()=>setF({...f,craving:null})}>Clear {f.craving} cuisine</button>}
        </div>
      </Modal>}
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
