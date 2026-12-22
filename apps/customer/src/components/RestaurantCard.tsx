import { Link } from 'react-router-dom';
import { inr } from '@swad/shared';
import type { Restaurant } from '../types';
import { estimatedDistance } from '../lib/nearby';
import { Img } from './Bits';
import { Icon } from './Icon';
import { FavouriteButton } from './FavouriteButton';

/** All text stays below the photo. The heart is a separate button, never nested in a link. */
export function RestaurantCard({ r }: { r: Restaurant }) {
  return (
    <article className="rcard" data-restaurant-id={r.id} data-distance-km={r.distanceKm}>
      <Link className="card-link" to={`/r/${r.id}`}>
        <div className="pic"><Img src={r.img} alt="" /></div>
        <div className="body">
          <h3>{r.name}</h3>
          <div className="rating restaurant-rating">
            <span className="rating-score"><span className="star" aria-hidden="true">★</span> {r.rating.toFixed(1)}</span>
            <span className="rating-cost">{inr(r.costForTwo)} for two</span>
          </div>
          {r.offer && <span className="offer"><Icon name="percent" /> {r.offer}</span>}
          <div className="m" style={{ fontSize: '1.0625rem' }}>{r.cuisines.join(' · ')}</div>
          <div className="seg">
            <span className="tag"><Icon name="clock" /> {r.eta} min</span>
            <span className="tag">{r.area}</span>
            {r.pureVeg && <span className="tag" style={{color:'var(--veg)'}}><Icon name="leaf"/> Pure veg</span>}
            {r.highProtein && <span className="tag"><Icon name="dumbbell"/> High protein</span>}
          </div>
          <div className="m restaurant-distance"><Icon name="pin"/> {estimatedDistance(r)} away · estimated</div>
          <div className="m restaurant-verified"><Icon name="shield" style={{color:'var(--ok)'}}/> Sample kitchen</div>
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
        <div className="pic"><Img src={r.img} alt=""/></div>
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
