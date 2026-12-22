import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChipTabs, Empty } from '@swad/ui';
import { CITIES } from '../data/catalog';
import { localSuggestions, restaurantsForLocation } from '../lib/nearby';
import { useCustomer } from '../store/useCustomerStore';
import { matchesText } from '../store/selectors';
import { useT } from '../lib/i18n';
import { Icon } from '../components/Icon';
import { SuggestedFoodCard } from '../components/SuggestedFoodCard';
import { RestaurantCard } from '../components/RestaurantCard';

export default function Search() {
  const s = useCustomer();
  const t = useT();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const q = params.get('q') ?? '';
  const [input, setInput] = useState(q);
  useEffect(()=>setInput(q),[q]);
  const [tab, setTab] = useState<'dishes' | 'kitchens'>('dishes');

  const inCity = restaurantsForLocation(s.deliveryLocation);
  const kitchens = q ? inCity.filter((r) => matchesText(r, q) && (!s.vegMode || r.menu.some((d) => d.diet === 'veg'))) : [];
  const term = q.toLowerCase();
  const dishes = q
    ? inCity.flatMap((r) =>
        r.menu
          .filter((d) => (d.name.toLowerCase().includes(term) || d.section.toLowerCase().includes(term) || r.cuisines.some((c) => c.toLowerCase().includes(term)) || (term === 'pure veg' && r.pureVeg)) && (!s.vegMode || d.diet === 'veg'))
          .map((d) => ({ d, r })),
      )
    : [];

  const go = (v: string) => {
    if (!v.trim()) return;
    s.addRecentSearch(v.trim());
    setInput(v.trim());
    nav(`/search?q=${encodeURIComponent(v.trim())}`);
  };
  const popular=[...new Set([...(CITIES.find(c=>c.name===s.city)?.popular??[]).filter(p=>inCity.some(r=>matchesText(r,p))),...localSuggestions(inCity,s.vegMode).map(({d})=>d.name)])].slice(0,8);

  return (
    <div className="search-page">
      <h1 className="page-title">{t('search')}</h1>
      <p className="m page-subtitle">Near {s.deliveryLocation.area || s.city}</p>
      <form
        className="searchrow"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(input);
        }}
      >
        <input aria-label="Search dishes or kitchens" placeholder={t('searchPh')} value={input} onChange={(e) => setInput(e.target.value)} />
        {input && <button className="btn alt search-clear" type="button" aria-label="Clear search" onClick={()=>{setInput('');nav('/search');}}>Clear</button>}
        <button className="btn lg" aria-label="Search">
          <Icon name="search" /> {t('search')}
        </button>
      </form>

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
          <h2 className="result-title">Results for “{q}”</h2>
          <p className="m">Near {s.deliveryLocation.area||s.city} · nearest restaurants first</p>
          <ChipTabs
            value={tab}
            onChange={setTab}
            options={[
              { value: 'dishes', label: 'Dishes', count: dishes.length },
              { value: 'kitchens', label: 'Kitchens', count: kitchens.length },
            ]}
          />
          {tab === 'kitchens' ? (
            kitchens.length ? (
              <div className="rcard-grid">
                {kitchens.map((r) => <RestaurantCard key={r.id} r={r} />)}
              </div>
            ) : (
              <Empty>No kitchens near {s.deliveryLocation.area||s.city} match “{q}”.</Empty>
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
