import type { OrderStatus, Theme } from '@swad/shared';

export type RestaurantStatus = 'pending' | 'approved' | 'suspended';
export type RiderKyc = 'pending' | 'verified' | 'suspended';

export interface Restaurant {
  id: number;
  n: string;
  area: string;
  status: RestaurantStatus;
  comm: number;
  fssai: boolean;
  licenseNumber?:string;
  rating: string;
}

export interface Rider {
  id: number;
  n: string;
  veh: string;
  kyc: RiderKyc;
  on: boolean;
  cash: number;
  docs: string;
  deliv: number;
}

export interface Customer {
  id: number;
  n: string;
  orders: number;
  spend: number;
  blocked: boolean;
}

export interface Order {
  pickupConfirmed?:boolean;
  riderStage?:string;
  id: number;
  cust: string;
  restaurantName?: string;
  riderName?: string|null;
  rest: number;
  rider: number | null;
  st: OrderStatus;
  sub: number;
  fee: number;
  total: number;
  pay: 'online' | 'cod';
  at: number;
  /** [status, timestamp] newest first */
  ev: [OrderStatus, number][];
}

export interface Ticket {
  id: number;
  orderId?:number|null;
  releaseStatus?:string|null;
  restaurantId?:number|null;
  who: 'Restaurant' | 'Rider' | 'Customer';
  name: string;
  msg: string;
  st: 'open' | 'resolved';
  at: number;
  reply?: string;
}

export interface AdminUser {
  id: number;
  n: string;
  r: string;
}

export interface PlatformSettings {
  comm: number;
  gst: number;
  fee: number;
  base: number;
  perkm: number;
  peak: number;
  peakFrom: string;
  peakTo: string;
  minOrder: number;
  radius: number;
  slabs: [number, number][];
  zones: Record<string, boolean>;
}

export type NumericSetting = 'comm' | 'gst' | 'fee' | 'base' | 'perkm' | 'peak' | 'minOrder' | 'radius';

export interface LogEntry {
  t: number;
  a: string;
}

export interface AdminData {
  pendingCounts?:{restaurants:number;riders:number;tickets:number;unassigned:number};
  dashboard?:{total:number;today:number;live:number;cancelled:number;gmv:number;commission:number;online:number;verified:number;hours:number[]};
  theme: Theme;
  signedOut: boolean;
  set: PlatformSettings;
  rests: Restaurant[];
  riders: Rider[];
  custs: Customer[];
  orders: Order[];
  tickets: Ticket[];
  admins: AdminUser[];
  log: LogEntry[];
  paid: Record<string, boolean>;
  settlementRows?:{key:string;name:string;type:'Restaurant'|'Rider';gross:number;commission:number;gst:number;net:number;count:number}[];
}
