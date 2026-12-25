import type { OrderStatus, Theme, CatalogueImageSource } from '@swad/shared';

export interface PartnerOrder {
  id: number;
  cust: string;
  items: string; // "2 × Chicken biryani"
  sub: number;
  st: OrderStatus;
  at: number;
  acc: number; // accepted at
  eta: number; // promised prep minutes
  prep?: number; // actual prep minutes
  note: string;
  settlement?:{gross:number;commission:number;gst:number;net:number};
  paid?:boolean;
  acceptDeadline?:number;
  pickupRequired?:boolean;
  pickupConfirmed?:boolean;
  why?: string; // rejection reason
}

export interface Dish {
  id: number;
  n: string;
  price: number;
  prep: number;
  sec: string;
  veg: boolean;
  best: boolean;
  on: boolean;
  desc?: string;
  img?: string; // catalogue photo reference, legacy image URL or unsaved data URL
  displayImg?: string; // server-selected photo; never persisted as an upload
  imageSource?: CatalogueImageSource;
  from?: string;
  to?: string;
  variants?: string; // "Half, 150" per line
  addons?: string; // "Extra raita, 20" per line
  protein?:number;
  kcal?:number;
  stock?: number | null;
  lowStock?: boolean;
  until?: string; // sold-out note
}

export interface Review {
  r: number;
  t: string;
  cust: string;
  oid: number;
  reply?: string;
}

export interface Offer {
  id: number;
  t: string;
  pct: number;
  min: number;
  on: boolean;
}

export interface AdCampaign {
  id: number;
  t: string;
  b: number;
  d: number;
  on: boolean;
}

export interface StaffMember {
  id: number;
  n: string;
  p: string;
  r: 'Manager' | 'Kitchen' | 'Cashier';
}

export interface Ticket {
  id: number;
  s: string;
  m: string;
  status?:string;
  reply?:string;
  at: number;
}

export interface RestaurantProfile {
  name: string;
  cuisines: string;
  desc: string;
  two: number;
  cover: string;
  logo: string;
  owner: string;
  phone: string;
  email: string;
  street: string;
  area: string;
  city: string;
  pin: string;
  opens: string;
  closes: string;
  eta: number;
  fee: number;
  min: number;
  banner: string;
  veg: boolean;
  coordinates?:{lat:number;lng:number}|null;
  fssaiNumber?:string;
}

export interface PartnerData {
  newOrderCount?:number;
  overviewStats?:{today:number;week:number;del:number;placed:number;live:number;newc:number;acc:number;canc:number;prep:number|null;aov:number;rating:string;delivered:number;reviewCount:number;dishCount:number}|null;
  theme: Theme;
  signedOut: boolean;
  approved: boolean;
  accepting: boolean;
  reopen: string;
  auto: boolean;
  commission: number;
  nid: number;
  p: RestaurantProfile;
  sections: string[];
  dishes: Dish[];
  orders: PartnerOrder[];
  reviews: Review[];
  offers: Offer[];
  ads: AdCampaign[];
  staff: StaffMember[];
  tickets: Ticket[];
  leave: string;
}
