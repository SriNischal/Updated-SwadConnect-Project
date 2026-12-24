import { Link } from 'react-router-dom';
import { inr } from '@swad/shared';
import type { Dish, Restaurant } from '../types';
import { Img, PhotoLabel, VegMark } from './Bits';
import { Icon } from './Icon';
import { FavouriteButton } from './FavouriteButton';
import { DishOrderControl } from './DishOrderControl';
import { shownPrice, estimatedDistance } from '../lib/nearby';

export function SuggestedFoodCard({ dish, restaurant, protein=false, available=true, showDistance=false }:
  {dish:Dish;restaurant:Restaurant;protein?:boolean;available?:boolean;showDistance?:boolean}) {
  return (
    <article className="mini suggested-food-card" data-restaurant-id={restaurant.id} data-dish-id={dish.id}>
      <Link className="card-link" to={`/r/${restaurant.id}#${dish.id}`}>
        <div className="pic"><Img src={dish.img} alt=""/><PhotoLabel source={dish.imageSource} overlay/></div>
        <div className="b">
          <span className="suggested-food-name"><VegMark diet={dish.diet}/> <b>{dish.name}</b></span>
          <span className="suggested-price">{inr(shownPrice(dish))}{dish.variants?.length ? <small> onwards</small> : null}</span>
          <span className="m suggested-food-meta"><span>{restaurant.name}</span></span>
          {showDistance&&available&&<span className="m suggested-distance"><Icon name="pin"/> {estimatedDistance(restaurant)} · est.</span>}
          {protein&&<div className="suggested-food-nutrition">
            {dish.protein!=null&&<span className="ptag">{dish.protein} g protein</span>}
            {dish.kcal!=null&&<span className="ptag" style={{background:'var(--panel2)',color:'var(--mute)'}}>{dish.kcal} kcal</span>}
          </div>}
          {!available&&<span className="m unavailable-note">Not available at this location</span>}
        </div>
      </Link>
      {available&&<div className="mini-order-controls"><DishOrderControl dish={dish} r={restaurant} available={available}/></div>}
      <FavouriteButton restaurantId={restaurant.id} dishId={dish.id} name={dish.name}/>
    </article>
  );
}
