import type { Theme, CatalogueImageSource } from '@swad/shared';

export type Diet = 'veg' | 'egg' | 'nonveg';
export type Lang = 'en' | 'hi' | 'te';

export interface Dish {
  id: string;
  name: string;
  desc: string;
  price: number;
  diet: Diet;
  section: string;
  img?: string;
  imageSource?: CatalogueImageSource;
  bestseller?: boolean;
  protein?: number; // grams per serving
  kcal?: number;
  healthy?: boolean;
  variants?: [string, number][]; // [label, price] — replaces base price
  addons?: [string, number][]; // [label, extra price]
}

export interface Coordinates { lat: number; lng: number }

export interface DeliveryLocation {
  city: string;
  area: string;
  state?: string;
  pin?: string;
  coordinates?: Coordinates;
  coordinateSource?: 'locality' | 'gps' | 'google' | 'manual';
}

export interface Restaurant {
  id: string;
  name: string;
  city: string;
  area: string;
  cuisines: string[];
  rating: number;
  ratingCount: string;
  costForTwo: number;
  eta: number;
  distanceKm: number;
  distanceKnown?:boolean;
  coordinates?: Coordinates;
  img: string;
  imageSource?: CatalogueImageSource | null;
  logo?: string;
  offer?: string;
  pureVeg?: boolean;
  hasEgg?: boolean;
  highProtein?: boolean;
  menu: Dish[];
  accepting?:boolean;
  deliveryFee?:number;
  minimumOrder?:number;
  radius?:number;
  reviews?:{name:string;stars:number;text:string;when:string}[];
}

export interface City {
  name: string;
  popular: string[];
}

export interface Address extends DeliveryLocation {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  line: string;
}

export interface CartLine {
  key: string; // dishId + chosen options
  dishId: string;
  name: string;
  diet: Diet;
  unit: number;
  qty: number;
  options: string[];
}

export interface Cart {
  restaurantId: string | null;
  lines: CartLine[];
}

export interface Bill {
  items: number;
  delivery: number;
  deliveryWaived: boolean;
  platform: number;
  packaging: number;
  gst: number;
  discount: number;
  tip: number;
  donation: number;
  total: number;
}

export type TrackStage = 'placed' | 'preparing' | 'assigned' | 'picked' | 'arriving' | 'delivered';

export interface CustomerOrder {
  restaurantImage?:string;
  restaurantImageSource?:CatalogueImageSource;
  id: number;
  restaurantId: string;
  restaurantName: string;
  lines: CartLine[];
  bill: Bill;
  payment: string;
  address: string;
  instructions: string[];
  note: string;
  placedAt: number;
  scheduledFor?: string;
  handoverCode: string;
  rider: { name: string; vehicle: string; rating: number };
  cancelled?: boolean;
  serverStage?:TrackStage;
  serverStatus?:string;
  canCancel?:boolean;
  etaMinutes?:number;
  rating?: { food: number; rider: number; text: string };
}

export interface Notification {
  id: number;
  title: string;
  body: string;
  at: number;
  read: boolean;
}

export interface CustomerData {
  pastRestaurantIds?:string[];
  foodPreference?:{diet:string;budget:number;allergens:boolean}|null;
  theme: Theme;
  lang: Lang;
  signedOut: boolean;
  name: string;
  phone: string;
  city: string;
  deliveryLocation: DeliveryLocation;
  addresses: Address[];
  addressId: string;
  vegMode: boolean;
  favourites: string[];
  favouriteDishes: string[];
  cart: Cart;
  coupon: string | null;
  tip: number;
  donate: boolean;
  orders: CustomerOrder[];
  nextOrderId: number;
  wallet: number;
  member: boolean;
  recentSearches: string[];
  notifications: Notification[];
}
