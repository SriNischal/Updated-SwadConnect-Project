import { inr } from '@swad/shared';
import type { Dish, Restaurant } from '../types';
import { Img, PhotoLabel, VegMark } from './Bits';
import { FavouriteButton } from './FavouriteButton';
import { DishOrderControl } from './DishOrderControl';

export function DishRow({ dish, r, available=true }: { dish: Dish; r: Restaurant; available?:boolean }) {
  return (
    <article className={`dish${dish.img ? '' : ' noimg'}`} id={dish.id} aria-label={dish.name}>
      <div className="g">
        <div className="dish-labels"><VegMark diet={dish.diet}/>{dish.bestseller&&<span className="besttag">★ Bestseller</span>}</div>
        <h4>{dish.name}</h4>
        <b className="dish-price">{dish.variants ? `${inr(dish.variants[0][1])} onwards` : inr(dish.price)}</b>
        <p className="dish-description m">{dish.desc}</p>
        <div className="dish-nutrition">
          {dish.protein&&<span className="ptag">{dish.protein} g protein</span>}
          {dish.kcal&&<span className="ptag neutral">{dish.kcal} kcal</span>}
          {dish.healthy&&<span className="ptag">Healthy pick</span>}
        </div>
      </div>
      <div className="pic">
        <div className="dish-photo"><Img src={dish.img} alt=""/><PhotoLabel source={dish.imageSource} overlay/><FavouriteButton restaurantId={r.id} dishId={dish.id} name={dish.name}/></div>
        <DishOrderControl dish={dish} r={r} available={available}/>
      </div>
    </article>
  );
}
