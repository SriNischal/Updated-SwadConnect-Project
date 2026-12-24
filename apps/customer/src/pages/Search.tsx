import { useState,useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChipTabs, Empty, useServerPage, ServerPageControls } from '@swad/ui';
import { CITIES,RESTAURANTS } from '../data/catalog';
import { CONNECTED,connected } from '../services/connected';
import { knownLocation } from '../data/locations';
import type {Dish,Restaurant} from '../types';
import { localSuggestions, restaurantsForLocation } from '../lib/nearby';
import { useCustomer } from '../store/useCustomerStore';
import { matchesText } from '../store/selectors';
import { useT } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { SuggestedFoodCard } from '../components/SuggestedFoodCard';
import { RestaurantCard } from '../components/RestaurantCard';
import { PageHeading, CustomerEmpty } from '../components/CustomerUI';

function DemoSearch() {
  const s = useCustomer();
  const t = useT();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  const [selection, setSelection] = useState<{query:string;tab:'dishes'|'kitchens'}>();

  const inCity = restaurantsForLocation(s.deliveryLocation);
  const kitchens = q ? inCity.filter((r) => matchesText(r, q) && (!s.vegMode || r.menu.some((d) => d.diet === 'veg'))) : [];
  const term = q.toLowerCase();
  const dishes = q
    ? inCity.flatMap((r) =>
        r.menu
          .filter((d) => (d.name.toLowerCase().includes(term) || r.name.toLowerCase().includes(term) || d.section.toLowerCase().includes(term) || r.cuisines.some((c) => c.toLowerCase().includes(term)) || (term === 'pure veg' && r.pureVeg)) && (!s.vegMode || d.diet === 'veg'))
          .map((d) => ({ d, r })),
      )
    : [];

  const exactRestaurant = kitchens.some(r=>r.name.toLowerCase()===term);
  const tab = selection?.query===q ? selection.tab : exactRestaurant||(!dishes.length&&kitchens.length) ? 'kitchens' : 'dishes';
  const setTab = (tab:'dishes'|'kitchens') => setSelection({query:q,tab});

  const go = (v: string) => {
    if (!v.trim()) return;
    s.addRecentSearch(v.trim());
    nav(`/search?q=${encodeURIComponent(v.trim())}`);
  };
  const popular=[...new Set([...(CITIES.find(c=>c.name===s.city)?.popular??[]).filter(p=>inCity.some(r=>matchesText(r,p))),...localSuggestions(inCity,s.vegMode).map(({d})=>d.name)])].slice(0,8);

  return (
    <div className="search-page">
      <PageHeading title={q?"Results for “"+q+"”":"Discover food near you"} subtitle={"Near "+(s.deliveryLocation.area||s.city)+(q?" · nearest restaurants first":"")} back={{to:"/",label:"Back to food"}}/>
      {!q ? (
        <section className="card search-discovery">
          {s.recentSearches.length > 0 && (
            <>
              <div className="eyebrow">Recent searches</div>
              <div className="seg" style={{ margin: '0.75rem 0 1.75rem' }}>
                {s.recentSearches.map((r) => (
                  <button key={r} className="chip" onClick={() => go(r)}>
                    <Icon name="clock" /> {r}
                  </button>
                ))}
              </div>
            </>
          )}
          <div className="eyebrow">{t('popularIn', { city: s.deliveryLocation.area||s.city })}</div>
          {!inCity.length&&<Empty>No restaurants available at this delivery location. Change the location in the header.</Empty>}
          <div className="seg" style={{ marginTop: '0.75rem' }}>
            {popular.map((p) => (
              <button key={p} className="chip" onClick={() => go(p)}>
                {p}
              </button>
            ))}
          </div>
        </section>
      ) : (
        <>
          
          <ChipTabs
            value={tab}
            onChange={setTab}
            options={[
              { value: 'dishes', label: 'Dishes', count: dishes.length },
              { value: 'kitchens', label: 'Restaurants', count: kitchens.length },
            ]}
          />
          {tab === 'kitchens' ? (
            kitchens.length ? (
              <div className="rcard-grid">
                {kitchens.map((r) => <RestaurantCard key={r.id} r={r} />)}
              </div>
            ) : (
              <Empty>No restaurants near {s.deliveryLocation.area||s.city} match “{q}”.</Empty>
            )
          ) : dishes.length ? (
            <div className="food-grid">
              {dishes.map(({ d, r }) => (
                <SuggestedFoodCard key={d.id} dish={d} restaurant={r} protein={d.protein!=null} showDistance />
              ))}
            </div>
          ) : (
            <Empty>
              No dishes near {s.deliveryLocation.area||s.city} match “{q}”. Try another city from the location menu.
            </Empty>
          )}
        </>
      )}
    </div>
  );
}

function ConnectedDiscovery(){
 const s=useCustomer();const [params]=useSearchParams();const q=params.get('q')??'';
 const nav=useNavigate();const [kind,setKind]=useState<'dishes'|'restaurants'>('dishes');
 const [budget,setBudget]=useState('');const [protein,setProtein]=useState(false);
 const loc=knownLocation(s.deliveryLocation);
 const result=useServerPage<{restaurant:Restaurant;dish:Dish|null}>(connected,'/customer/discovery/page',{
   city:loc.city,area:loc.area,lat:loc.coordinates?.lat,lng:loc.coordinates?.lng,q:q.trim().slice(0,100),
   kind,veg:s.vegMode?'true':undefined,high_protein:protein?'true':undefined,max_price:budget||undefined
 });
 // Retain selected cart restaurant for layout labels; checkout loads full menu.
 useEffect(()=>{
   if(result.controls.loading)return;
   const retained=RESTAURANTS.filter(r=>r.id===s.cart.restaurantId);
   const current=new Map(retained.map(r=>[r.id,r]));
   for(const item of result.items)if(!current.has(item.restaurant.id))current.set(item.restaurant.id,item.restaurant);
   RESTAURANTS.splice(0,RESTAURANTS.length,...current.values());
 },[result.items,result.controls.loading,s.cart.restaurantId]);
 return <div className="search-page">
   <PageHeading title={q?'Results for “'+q+'”':'Discover food near you'} subtitle={'Near '+(loc.area||loc.city)+' · closest available kitchens first'} back={{to:'/',label:'Back to food'}}/>
   {!q&&s.recentSearches.length>0&&<section className="card search-discovery"><h3>Recent searches</h3><div className="seg">{s.recentSearches.map(v=><button key={v} className="chip" onClick={()=>nav('/search?q='+encodeURIComponent(v))}>{v}</button>)}</div></section>}
   <ChipTabs value={kind} onChange={setKind} options={[{value:'dishes',label:'Dishes'},{value:'restaurants',label:'Restaurants'}]}/>
   <div className="sc-feature-panel" style={{marginBottom:'.7rem'}}><div className="sc-feature-form">
      <label className="sc-feature-field">Base menu price<select value={budget} onChange={e=>setBudget(e.target.value)}><option value="">Any price</option><option value="199">Up to ₹199</option><option value="299">Up to ₹299</option><option value="499">Up to ₹499</option></select></label>
      <label className="sc-feature-checkbox"><input type="checkbox" checked={protein} onChange={e=>setProtein(e.target.checked)}/><span>20g+ published protein</span></label>
   </div><p className="m">Options and delivery charges can change the final total. Protein values are restaurant-provided.</p></div>
   {result.items.length?<div className={kind==='dishes'?'food-grid':'rcard-grid'}>{result.items.map(x=>x.dish?<SuggestedFoodCard key={x.dish.id} dish={x.dish} restaurant={x.restaurant} protein={x.dish.protein!=null} showDistance/>:<RestaurantCard key={x.restaurant.id} r={x.restaurant}/>)}</div>:<Empty>{result.controls.loading?'Searching nearby…':'No available matches. Try another search, location or filter.'}</Empty>}
   <ServerPageControls page={result.controls} count={result.items.length} noun={kind}/>
 </div>;
}
export default function Search(){return CONNECTED?<ConnectedDiscovery/>:<DemoSearch/>;}
