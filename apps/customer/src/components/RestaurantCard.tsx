import { Link } from 'react-router-dom';
import { inr } from '@swad/shared';
import type { Restaurant } from '../types';
import { estimatedDistance } from '../lib/nearby';
import { Img, PhotoLabel } from './Bits';
import { Icon } from './Icon';
import { FavouriteButton } from './FavouriteButton';

/** All text stays below the photo. The heart is a separate button, never nested in a link. */
export function RestaurantCard({ r }: { r: Restaurant }) {
  return (
    <article className="rcard" data-restaurant-id={r.id} data-distance-km={r.distanceKm}>
      <Link className="card-link" to={`/r/${r.id}`}>
        <div className="pic"><Img src={r.img} alt="" /><PhotoLabel source={r.imageSource} overlay/></div>
        <div className="body">
          <div className="restaurant-title-row"><h3>{r.name}</h3></div>
          <div className="restaurant-meta"><span className="rating-score" aria-label={r.rating.toFixed(1)+" stars"}><Icon name="star" filled/> {r.ratingCount==='0'?'New':r.rating.toFixed(1)}</span><span><Icon name="clock"/> {r.eta} min</span><span><Icon name="pin"/> {estimatedDistance(r)}</span><span>{inr(r.costForTwo)} for two</span></div>
          <div className="restaurant-cuisine">{r.cuisines.join(' · ')} <span className="area-label">· {r.area}</span></div>
          {(r.pureVeg||r.highProtein)&&<div className="restaurant-diet">{r.pureVeg&&<span><Icon name="leaf"/> Pure veg</span>}{r.highProtein&&<span><Icon name="dumbbell"/> Protein picks</span>}</div>}
          {r.offer&&<div className="restaurant-offer"><Icon name="ticket"/> <span>{r.offer}</span></div>}
        </div>
      </Link>
      <FavouriteButton restaurantId={r.id} name={r.name}/>
    </article>
  );
}

export function MiniCard({ r, note, available=true }: { r: Restaurant; note?: string; available?:boolean }) {
  return (
    <article className="mini">
      <Link className="card-link" to={`/r/${r.id}`}>
        <div className="pic"><Img src={r.img} alt=""/><PhotoLabel source={r.imageSource} overlay/></div>
        <div className="b">
          <b>{r.name}</b>
          <span className="m">★ {r.rating.toFixed(1)} · {r.eta} min · {r.area}</span>
          {note&&<span className="m" style={{color:'var(--acct)',fontWeight:700}}>{note}</span>}
          {!available&&<span className="m unavailable-note">Not available at this delivery location</span>}
        </div>
      </Link>
      <FavouriteButton restaurantId={r.id} name={r.name}/>
    </article>
  );
}
