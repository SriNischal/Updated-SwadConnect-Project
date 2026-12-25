import type { RiderPay, Theme } from '@swad/shared';

/** Rider-side delivery lifecycle. */
export type DeliveryStatus = 'req' | 'toRest' | 'atRest' | 'picked' | 'atCust' | 'done' | 'rejected';

export interface Delivery {
  id: number;
  st: DeliveryStatus;
  rest: string;
  ra: string; // restaurant area
  cust: string;
  ca: string; // customer area
  pk: number; // pickup km
  dr: number; // drop km
  pay: RiderPay;
  cod: boolean;
  amt: number; // cash to collect
  assignmentReleased?:boolean;
  codeRetryAt?:number|null;
  kitchenReady?:boolean;
  pickupRequired?:boolean;
  pickupConfirmed?:boolean;
  otp: string; // demo only: the server must never send this to the rider
  at: number;
}

export type DocKey = 'aadhaar' | 'licence' | 'rc' | 'bank' | 'photo';
/** 0 not uploaded, 1 under review, 2 verified */
export type DocState = 0 | 1 | 2;

export interface RiderProfile {
  name: string;
  phone: string;
  vehicle: string;
  plate: string;
  city: string;
  bank: string;
  ifsc: string;
  emg: string;
  emgp: string;
}

export interface Ticket {
  id: number;
  s: string;
  m: string;
  status?:string;
  reply?:string;
}

export interface RiderData {
  kycStatus?:"pending"|"verified"|"suspended";
  earningsSummary?:{today:number;week:number;n:number}|null;
  theme: Theme;
  signedOut: boolean;
  online: boolean;
  since: number;
  mins: number;
  shift: 'full' | 'part';
  nid: number;
  orders: Delivery[];
  cash: number;
  rej: number;
  p: RiderProfile;
  docs: Record<DocKey, DocState>;
  tickets: Ticket[];
}
