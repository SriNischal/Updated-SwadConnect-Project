import { useCustomer } from '../store/useCustomerStore';
import { favouriteDishKey } from '../lib/nearby';
import { Icon } from './Icon';

export function FavouriteButton({ restaurantId, dishId, name, inline=false }:{restaurantId:string;dishId?:string;name:string;inline?:boolean}) {
  const fav=useCustomer(s=>dishId?s.favouriteDishes.includes(favouriteDishKey(restaurantId,dishId)):s.favourites.includes(restaurantId));
  const toggleRestaurant=useCustomer(s=>s.toggleFavourite);
  const toggleDish=useCustomer(s=>s.toggleFavouriteDish);
  return (
    <button type="button" className={`${inline?'pillbtn favourite-inline':'heart'}${fav?' on':''}`}
      aria-label={fav?`Remove ${name} from favourites`:`Add ${name} to favourites`}
      title={fav?'Remove from favourites':'Add to favourites'} aria-pressed={fav}
      onClick={e=>{e.preventDefault();e.stopPropagation();if(dishId)toggleDish(restaurantId,dishId);else toggleRestaurant(restaurantId);}}>
      <Icon name="heart" filled={fav}/>
    </button>
  );
}
