import type { City, Dish, Restaurant } from '../types';
import { img, type ImgKey } from './images';
import { knownLocality } from './locations';

/** Static catalogue. Later: GET /customer/restaurants?city=… and GET /customer/restaurants/:id */

// Only public zone rules for the active connected city are stored here.
export const DELIVERY_ZONES:{area:string;enabled:boolean;radius:number;minimum:number}[]=[];
export const LEGACY_CLOSED_ZONES:string[]=[];
export const CITIES: City[] = [
  { name: 'Delhi NCR', popular: ['Chole bhature', 'Butter chicken', 'Momos'] },
  { name: 'Hyderabad', popular: ['Dum biryani', 'Haleem', 'Irani chai'] },
  { name: 'Vijayawada', popular: ['Biryani', 'Pesarattu', 'Ulavacharu'] },
];

type T = Omit<Dish, 'id' | 'img'> & { key: string; img?: ImgKey };

const MENUS: Record<string, T[]> = {
  biryani: [
    { key: 'cdb', name: 'Chicken Dum Biryani', desc: 'Slow-cooked in a sealed handi with saffron, fried onions and mint. Served with raita and salan.', price: 299, diet: 'nonveg', section: 'Biryani', img: 'biryaniServe', bestseller: true, protein: 38, kcal: 780, variants: [['Half', 299], ['Full', 449], ['Family pack (serves 3)', 899]], addons: [['Extra raita', 30], ['Mirchi ka salan', 40], ['Boiled egg', 25]] },
    { key: 'mb', name: 'Mutton Biryani', desc: 'Tender goat on the bone layered with aged basmati.', price: 389, diet: 'nonveg', section: 'Biryani', img: 'muttonBiryani', protein: 42, kcal: 860, variants: [['Half', 389], ['Full', 579]] },
    { key: 'eb', img: 'eggBiryani', name: 'Egg Biryani', desc: 'Two masala-fried eggs over fragrant biryani rice.', price: 229, diet: 'egg', section: 'Biryani', protein: 22, kcal: 640 },
    { key: 'vb', img: 'vegBiryani', name: 'Veg Dum Biryani', desc: 'Seasonal vegetables and paneer, dum cooked.', price: 219, diet: 'veg', section: 'Biryani', kcal: 590 },
    { key: 'c65', img: 'chicken65', name: 'Chicken 65', desc: 'Crisp, curry-leaf tempered, fiery red.', price: 249, diet: 'nonveg', section: 'Starters', protein: 31, kcal: 420 },
    { key: 'p65', name: 'Paneer 65', desc: 'Paneer cubes tossed in a spicy yoghurt batter.', price: 229, diet: 'veg', section: 'Starters', protein: 18 },
    { key: 'combo', name: 'Biryani Combo', desc: 'Half chicken biryani + raita + gulab jamun. 20% off today.', price: 349, diet: 'nonveg', section: 'Combos', bestseller: true },
    { key: 'dkm', img: 'doubleKaMeetha', name: 'Double ka Meetha', desc: 'Hyderabadi bread pudding with dry fruits.', price: 99, diet: 'veg', section: 'Desserts' },
  ],
  north: [
    { key: 'bc', name: 'Butter Chicken', desc: 'Tandoori chicken in a velvety tomato-butter gravy.', price: 329, diet: 'nonveg', section: 'Mains', img: 'butterChicken', bestseller: true, protein: 34, kcal: 620, variants: [['Half', 329], ['Full', 499]] },
    { key: 'pbm', name: 'Paneer Butter Masala', desc: 'Soft paneer in a rich makhani gravy.', price: 279, diet: 'veg', section: 'Mains', img: 'paneerButter', protein: 21 },
    { key: 'dm', name: 'Dal Makhani', desc: 'Black lentils simmered overnight with butter and cream.', price: 229, diet: 'veg', section: 'Mains', bestseller: true, protein: 14 },
    { key: 'cb', img: 'chole', name: 'Chole Bhature', desc: 'Pindi chole with two fluffy bhature, onion and pickle.', price: 189, diet: 'veg', section: 'Mains' },
    { key: 'bn', img: 'naan', name: 'Butter Naan', desc: 'Tandoor-baked, brushed with butter.', price: 55, diet: 'veg', section: 'Breads' },
    { key: 'gn', name: 'Garlic Naan', desc: 'With roasted garlic and coriander.', price: 65, diet: 'veg', section: 'Breads' },
    { key: 'jr', name: 'Jeera Rice', desc: 'Basmati tempered with cumin.', price: 149, diet: 'veg', section: 'Rice' },
    { key: 'gj', img: 'gulab', name: 'Gulab Jamun (2 pcs)', desc: 'Warm, soaked in cardamom syrup.', price: 79, diet: 'veg', section: 'Desserts' },
  ],
  momos: [
    { key: 'csm', name: 'Chicken Steamed Momos', desc: '8 pcs, juicy filling, with fiery red chutney.', price: 159, diet: 'nonveg', section: 'Momos', img: 'momos', bestseller: true, protein: 19, variants: [['6 pcs', 129], ['8 pcs', 159], ['12 pcs', 219]] },
    { key: 'vsm', name: 'Veg Steamed Momos', desc: 'Cabbage, carrot and spring onion.', price: 129, diet: 'veg', section: 'Momos', img: 'momosPlates' },
    { key: 'cfm', name: 'Chicken Fried Momos', desc: 'Golden fried, crunchy edges.', price: 179, diet: 'nonveg', section: 'Momos' },
    { key: 'ptm', name: 'Paneer Tandoori Momos', desc: 'Charred in the tandoor, tossed in tikka masala.', price: 189, diet: 'veg', section: 'Momos', bestseller: true },
    { key: 'thk', name: 'Chicken Thukpa', desc: 'Tibetan noodle soup, warming and light.', price: 199, diet: 'nonveg', section: 'Soups & noodles', protein: 24, healthy: true },
    { key: 'cc', name: 'Chilli Chicken Dry', desc: 'Indo-Chinese classic with peppers.', price: 229, diet: 'nonveg', section: 'Starters' },
  ],
  south: [
    { key: 'md', name: 'Masala Dosa', desc: 'Crisp dosa, potato masala, sambar and two chutneys.', price: 129, diet: 'veg', section: 'Dosa', img: 'dosa', bestseller: true, kcal: 410, addons: [['Extra sambar', 20], ['Ghee topping', 25], ['Podi', 15]] },
    { key: 'grd', name: 'Ghee Roast Dosa', desc: 'Paper-thin and roasted in pure ghee.', price: 149, diet: 'veg', section: 'Dosa', img: 'dosaLeaf' },
    { key: 'iv', name: 'Idli Vada Combo', desc: '2 idli + 1 medu vada with sambar.', price: 99, diet: 'veg', section: 'Tiffins', img: 'southPlatter', bestseller: true },
    { key: 'pes', img: 'pesarattu', name: 'Pesarattu Upma', desc: 'Green moong dosa stuffed with upma. High in protein.', price: 139, diet: 'veg', section: 'Tiffins', protein: 18, healthy: true },
    { key: 'mt', img: 'miniTiffin', name: 'Mini Tiffin', desc: 'Mini idli, mini dosa, pongal, kesari and vada.', price: 179, diet: 'veg', section: 'Tiffins' },
    { key: 'fc', name: 'Filter Coffee', desc: 'Strong decoction, frothy milk, served in a davara.', price: 49, diet: 'veg', section: 'Beverages' },
    { key: 'rk', name: 'Rava Kesari', desc: 'Semolina, ghee, saffron.', price: 69, diet: 'veg', section: 'Sweets' },
  ],
  thali: [
    { key: 'dt', name: 'Deluxe Thali', desc: '2 sabzi, dal, paneer, rice, 3 rotis, raita, salad, sweet.', price: 279, diet: 'veg', section: 'Thalis', img: 'thaliTray', bestseller: true, kcal: 880 },
    { key: 'rt', name: 'Regular Thali', desc: 'Sabzi, dal, rice, 2 rotis, salad.', price: 199, diet: 'veg', section: 'Thalis', img: 'thali', kcal: 640 },
    { key: 'rc', img: 'rajmaRice', name: 'Rajma Chawal Bowl', desc: 'Kidney beans in a slow-cooked gravy over rice.', price: 169, diet: 'veg', section: 'Bowls', protein: 16, healthy: true },
    { key: 'ck', name: 'Chole Kulche', desc: 'Amritsari style with butter kulcha.', price: 149, diet: 'veg', section: 'Bowls' },
    { key: 'lassi', name: 'Sweet Lassi', desc: 'Thick, chilled, with malai.', price: 79, diet: 'veg', section: 'Beverages' },
  ],
  grill: [
    { key: 'ct', name: 'Chicken Tikka', desc: 'Boneless thigh, hung-curd marinade, charred in the tandoor.', price: 289, diet: 'nonveg', section: 'From the tandoor', img: 'tikkaMasala', bestseller: true, protein: 42, kcal: 390, healthy: true },
    { key: 'pt', name: 'Paneer Tikka', desc: 'Malai paneer with peppers and onion.', price: 259, diet: 'veg', section: 'From the tandoor', img: 'paneerTikka', protein: 28, kcal: 420 },
    { key: 'tc', name: 'Tandoori Chicken (Half)', desc: 'Classic red marinade, bone-in.', price: 329, diet: 'nonveg', section: 'From the tandoor', protein: 48, kcal: 480, healthy: true },
    { key: 'gcb', img: 'chickenBowl', name: 'Grilled Chicken Protein Bowl', desc: 'Tikka, brown rice, sprouts salad, mint dip. 45 g protein.', price: 299, diet: 'nonveg', section: 'Protein bowls', protein: 45, kcal: 520, healthy: true },
    { key: 'spb', img: 'paneerPlatter', name: 'Soya & Paneer Protein Bowl', desc: 'Soya chaap, paneer, quinoa, greens.', price: 279, diet: 'veg', section: 'Protein bowls', protein: 36, kcal: 490, healthy: true },
    { key: 'sk', name: 'Mutton Seekh Kebab', desc: 'Hand-pounded mince on skewers.', price: 309, diet: 'nonveg', section: 'From the tandoor', protein: 33 },
  ],
};

function menu(restId: string, kind: keyof typeof MENUS, priceFactor = 1): Dish[] {
  return MENUS[kind].map(({ key, img: k, ...d }) => ({
    ...d,
    id: `${restId}-${key}`,
    img: k ? img(k, 400) : undefined,
    price: Math.round((d.price * priceFactor) / 5) * 5,
    variants: d.variants?.map(([l, p]) => [l, Math.round((p * priceFactor) / 5) * 5] as [string, number]),
  }));
}

type R = Omit<Restaurant, 'menu' | 'img'> & { kind: keyof typeof MENUS; img: ImgKey; factor?: number };

const LIST: R[] = [
  { id: 'biryani-house', name: 'Biryani House', city: 'Delhi NCR', area: 'Hauz Khas', cuisines: ['Biryani', 'Mughlai', 'North Indian'], rating: 4.4, ratingCount: '12K+', costForTwo: 450, eta: 35, distanceKm: 4.2, img: 'biryaniServe', offer: '20% off on biryani combos', hasEgg: true, kind: 'biryani', factor: 1.05 },
  { id: 'punjabi-rasoi', name: 'Punjabi Rasoi', city: 'Delhi NCR', area: 'Rajouri Garden', cuisines: ['North Indian', 'Punjabi', 'Mughlai'], rating: 4.3, ratingCount: '8.4K', costForTwo: 500, eta: 30, distanceKm: 3.1, img: 'butterChicken', offer: 'Free gulab jamun above ₹499', kind: 'north' },
  { id: 'momo-mantra', name: 'Momo Mantra', city: 'Delhi NCR', area: 'Lajpat Nagar', cuisines: ['Momos', 'Tibetan', 'Chinese'], rating: 4.1, ratingCount: '5.2K', costForTwo: 250, eta: 22, distanceKm: 1.8, img: 'momos', offer: 'Flat ₹75 off above ₹349', kind: 'momos' },
  { id: 'udupi-swad', name: 'Udupi Swad', city: 'Delhi NCR', area: 'Karol Bagh', cuisines: ['South Indian', 'Dosa', 'Filter coffee'], rating: 4.6, ratingCount: '15K+', costForTwo: 300, eta: 25, distanceKm: 2.6, img: 'dosa', pureVeg: true, kind: 'south' },
  { id: 'thali-ghar', name: 'Thali Ghar', city: 'Delhi NCR', area: 'Connaught Place', cuisines: ['North Indian', 'Thali', 'Homestyle'], rating: 4.2, ratingCount: '3.9K', costForTwo: 350, eta: 28, distanceKm: 3.4, img: 'thaliTray', pureVeg: true, offer: '₹125 off above ₹449', kind: 'thali' },
  { id: 'tandoor-fit', name: 'Tandoor Fit', city: 'Delhi NCR', area: 'Gurugram Sector 29', cuisines: ['Kebabs', 'Healthy', 'High protein'], rating: 4.0, ratingCount: '2.1K', costForTwo: 600, eta: 40, distanceKm: 6.8, img: 'tikkaMasala', highProtein: true, kind: 'grill' },

  { id: 'nizams-dum', name: "Nizam's Dum Biryani", city: 'Hyderabad', area: 'Ameerpet', cuisines: ['Biryani', 'Hyderabadi', 'Mughlai'], rating: 4.5, ratingCount: '20K+', costForTwo: 500, eta: 32, distanceKm: 3.9, img: 'biryaniBowl', offer: '20% off on family packs', hasEgg: true, kind: 'biryani', factor: 1.1 },
  { id: 'tiffins-and-co', name: 'Tiffins & Co', city: 'Hyderabad', area: 'Kukatpally', cuisines: ['South Indian', 'Andhra', 'Tiffins'], rating: 4.4, ratingCount: '9.1K', costForTwo: 250, eta: 20, distanceKm: 1.5, img: 'southPlatter', pureVeg: true, kind: 'south', factor: 0.95 },
  { id: 'grill-nation', name: 'Grill Nation', city: 'Hyderabad', area: 'Gachibowli', cuisines: ['Kebabs', 'Healthy', 'North Indian'], rating: 4.1, ratingCount: '4.6K', costForTwo: 550, eta: 38, distanceKm: 5.2, img: 'paneerPlatter', highProtein: true, offer: 'Flat ₹100 off above ₹499', kind: 'grill' },

  { id: 'bezawada-biryani', name: 'Bezawada Biryani House', city: 'Vijayawada', area: 'Benz Circle', cuisines: ['Biryani', 'Andhra', 'Mughlai'], rating: 4.4, ratingCount: '6.8K', costForTwo: 400, eta: 30, distanceKm: 2.9, img: 'biryaniServe', offer: '20% off on biryani combos', hasEgg: true, kind: 'biryani', factor: 0.9 },
  { id: 'tiffin-tales', name: 'Tiffin Tales', city: 'Vijayawada', area: 'Labbipet', cuisines: ['South Indian', 'Tiffins', 'Andhra'], rating: 4.5, ratingCount: '4.2K', costForTwo: 200, eta: 18, distanceKm: 1.2, img: 'dosaLeaf', pureVeg: true, kind: 'south', factor: 0.85 },
  { id: 'spice-route', name: 'Spice Route', city: 'Vijayawada', area: 'Governorpet', cuisines: ['North Indian', 'Punjabi', 'Tandoor'], rating: 3.9, ratingCount: '1.7K', costForTwo: 450, eta: 34, distanceKm: 4.4, img: 'curryNaan', offer: '₹75 off above ₹399', kind: 'north', factor: 0.9 },
];

export const RESTAURANTS: Restaurant[] = LIST.map(({ kind, img: k, factor, ...r }) => ({ ...r, coordinates: knownLocality(r.city, r.area)?.coordinates, img: img(k, 900), menu: menu(r.id, kind, factor) }));

export const restaurantById = (id: string) => RESTAURANTS.find((r) => r.id === id);
export const dishById = (id: string) => {
  for (const r of RESTAURANTS) {
    const d = r.menu.find((x) => x.id === id);
    if (d) return { dish: d, restaurant: r };
  }
  return undefined;
};

export const REVIEWS = [
  { name: 'Ananya R.', stars: 5, text: 'Arrived piping hot and the portion was generous. Raita was fresh.', when: '2 days ago' },
  { name: 'Kiran P.', stars: 4, text: 'Great taste, slightly spicy for me. Packaging was spill-proof.', when: '1 week ago' },
  { name: 'Meghana S.', stars: 5, text: 'My go-to every Friday. Rider was polite and quick.', when: '2 weeks ago' },
];
