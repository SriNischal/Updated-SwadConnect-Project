import { CONNECTED, connected } from '../services/connected';
import { RESTAURANTS, DELIVERY_ZONES, LEGACY_CLOSED_ZONES } from '../data/catalog';
import { canonicalCity, DEMO_CITY_CENTRES, distanceBetween, knownLocation } from '../data/locations';
import type { DeliveryLocation, Dish, Restaurant } from '../types';

// The catalogue is a demo, not a live serviceability/route check.
export const DEMO_RADIUS_KM = 25;
export function restaurantsForLocation(input: DeliveryLocation) {
  const l = knownLocation(input);
  const origin = l.coordinates ?? DEMO_CITY_CENTRES[l.city];
  if(CONNECTED){
    const same=(a:string,b:string)=>a.trim().toLowerCase()===b.trim().toLowerCase();
    return RESTAURANTS.filter(r=>same(canonicalCity(r.city),l.city)&&r.accepting!==false).flatMap(r=>{
      const rules=DELIVERY_ZONES.filter(z=>same(z.area,r.area)||same(z.area,l.area));
      if(rules.some(z=>!z.enabled)||LEGACY_CLOSED_ZONES.includes(r.area)||LEGACY_CLOSED_ZONES.includes(l.area))return [];
      const radius=Math.min(r.radius??25,...rules.map(z=>z.radius));
      if(origin&&r.coordinates){const km=distanceBetween(origin,r.coordinates);return km<=radius?[{...r,distanceKm:km}]:[];}
      return !l.area||same(l.area,r.area)?[{...r,distanceKm:0}]:[];
    }).sort((a,b)=>a.distanceKm-b.distanceKm||a.name.localeCompare(b.name));
  }
  if (!origin) return [];
  return RESTAURANTS
    .filter(r => canonicalCity(r.city) === l.city && r.coordinates)
    .map(r => ({ ...r, distanceKm: distanceBetween(origin, r.coordinates!) }))
    .filter(r => r.distanceKm <= DEMO_RADIUS_KM)
    .sort((a,b) => a.distanceKm - b.distanceKm || a.name.localeCompare(b.name));
}
export function isRestaurantServiceable(location:DeliveryLocation, restaurantId:string) {
  // City-only estimates are for browsing. Checkout needs a mapped address.
  if(CONNECTED)return !!location.area&&restaurantsForLocation(location).some(r=>r.id===restaurantId&&(!!knownLocation(location).coordinates&&!!r.coordinates||r.area.toLowerCase()===location.area.toLowerCase()));
  return !!knownLocation(location).coordinates && restaurantsForLocation(location).some(r=>r.id===restaurantId);
}
export const estimatedDistance = (r:Restaurant) => CONNECTED&&(r.distanceKnown===false||!r.coordinates)?'Same locality':r.distanceKm < .1 ? 'Under 0.1 km' : `${r.distanceKm.toFixed(1)} km`;
export const favouriteDishKey = (restaurantId:string,dishId:string) => `${restaurantId}:${dishId}`;
export const shownPrice = (d:Dish) => d.variants?.[0][1] ?? d.price;
export function localFood(list:Restaurant[],vegMode:boolean) {
  return list.flatMap(r=>r.menu.filter(d=>!vegMode||d.diet==='veg').map(d=>({r,d})));
}
export function localSuggestions(list:Restaurant[],vegMode:boolean) {
  // Up to two dishes per restaurant, with bestsellers first. Nearest kitchens
  // remain first, so the suggestion rail updates whenever the location changes.
  return list.flatMap(r=>r.menu.filter(d=>!vegMode||d.diet==='veg')
    .slice().sort((a,b)=>Number(!!b.bestseller)-Number(!!a.bestseller)).slice(0,2)
    .map(d=>({r,d}))).slice(0,12);
}
