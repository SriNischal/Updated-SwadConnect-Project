import { connected, CONNECTED } from '../services/connected';
import type { ServerState } from '@swad/shared';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { pick } from '@swad/shared';
import { restaurantById, RESTAURANTS, DELIVERY_ZONES, LEGACY_CLOSED_ZONES } from '../data/catalog';
import { canonicalCity, knownLocation, locationLabel } from '../data/locations';
import { favouriteDishKey, isRestaurantServiceable } from '../lib/nearby';
import { DEFAULT_ADDRESSES, DEFAULT_NOTIFICATIONS, RIDERS } from '../data/content';
import type { Address, CartLine, CustomerData, CustomerOrder, DeliveryLocation, Dish, Lang } from '../types';
import { computeBill } from './selectors';

/**
 * Customer store, persisted to localStorage. When the API is ready, keep the
 * action names and call src/services/customer.service.ts from them.
 */
interface Actions {
  toggleTheme: () => void;
  setLang: (l: Lang) => void;
  signOut: () => void;
  signIn: () => void;
  setCity: (c: string) => void;
  selectLocation: (location: DeliveryLocation) => void;
  selectAddress: (id: string) => void;
  addAddress: (a: Omit<Address, 'id'>) => void;
  removeAddress: (id: string) => void;
  toggleVegMode: () => void;
  toggleFavourite: (restaurantId: string) => void;
  toggleFavouriteDish: (restaurantId: string, dishId: string) => void;
  /** Returns false when the cart holds another restaurant's items. */
  addToCart: (restaurantId: string, dish: Dish, opts?: { variant?: [string, number]; addons?: [string, number][] }) => boolean;
  replaceCartWith: (restaurantId: string, dish: Dish, opts?: { variant?: [string, number]; addons?: [string, number][] }) => void;
  changeQty: (key: string, delta: number) => void;
  clearCart: () => void;
  applyCoupon: (code: string | null) => void;
  setTip: (n: number) => void;
  toggleDonate: () => void;
  placeOrder: (o: { payment: string; instructions: string[]; note: string; scheduledFor?: string; expectedTotal?:number; idempotency?:string }) => number | Promise<number>;
  cancelOrder: (id: number) => void;
  rateOrder: (id: number, food: number, rider: number, text: string) => void;
  reorder: (id: number) => void;
  joinMembership: () => void;
  addMoney: (n: number) => void;
  addRecentSearch: (q: string) => void;
  markNotificationsRead: () => void;
}

export type CustomerState = CustomerData & Actions;

const DEFAULTS: CustomerData = {
  theme: typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  lang: 'en',
  signedOut: false,
  name: 'Bhavya',
  phone: '',
  city: 'Delhi NCR',
  deliveryLocation: knownLocation(DEFAULT_ADDRESSES[0]),
  addresses: DEFAULT_ADDRESSES.map(a=>({ ...a, ...knownLocation(a) })),
  addressId: 'a1',
  vegMode: false,
  favourites: [],
  favouriteDishes: [],
  cart: { restaurantId: null, lines: [] },
  coupon: null,
  tip: 0,
  donate: false,
  orders: [],
  nextOrderId: 7001,
  wallet: 250,
  member: false,
  recentSearches: [],
  notifications: DEFAULT_NOTIFICATIONS(Date.now()),
};

function lineFor(dish: Dish, opts?: { variant?: [string, number]; addons?: [string, number][] }): CartLine {
  const options = [...(opts?.variant ? [opts.variant[0]] : []), ...(opts?.addons ?? []).map((a) => a[0])];
  const unit = (opts?.variant ? opts.variant[1] : dish.price) + (opts?.addons ?? []).reduce((s, a) => s + a[1], 0);
  return { key: [dish.id, ...options].join('|'), dishId: dish.id, name: dish.name, diet: dish.diet, unit, qty: 1, options };
}

export const useCustomer = create<CustomerState>()(
  persist(
    immer((set, get) => ({
      ...DEFAULTS,

      toggleTheme: () => set((s) => void (s.theme = s.theme === 'dark' ? 'light' : 'dark')),
      setLang: (l) => set((s) => void (s.lang = l)),
      signOut: () => set((s) => void (s.signedOut = true)),
      signIn: () => set((s) => void (s.signedOut = false)),
      setCity: (c) => get().selectLocation({ city: c, area: '' }),
      selectLocation: (location) =>
        set((s) => {
          const next=knownLocation(location);
          s.deliveryLocation=next;
          s.city=next.city;
          // Browsing a new area must never silently retain an old checkout address.
          s.addressId='';
        }),
      selectAddress: (id) =>
        set((s) => {
          const a=s.addresses.find(x=>x.id===id);
          if (!a) return;
          s.addressId=id;
          s.deliveryLocation=knownLocation(a);
          s.city=s.deliveryLocation.city;
        }),
      addAddress: (a) =>
        set((s) => {
          const location=knownLocation(a);
          const id=globalThis.crypto?.randomUUID?.() ?? `a${Date.now()}-${Math.random().toString(36).slice(2)}`;
          s.addresses.push({ ...a, ...location, id });
          s.addressId=id;
          s.deliveryLocation=location;
          s.city=location.city;
        }),
      removeAddress: (id) =>
        set((s) => {
          s.addresses=s.addresses.filter(x=>x.id!==id);
          if (s.addressId===id) s.addressId='';
        }),
      toggleVegMode: () => set((s) => void (s.vegMode = !s.vegMode)),
      toggleFavourite: (rid) =>
        set((s) => {
          s.favourites = s.favourites.includes(rid) ? s.favourites.filter((x) => x !== rid) : [...s.favourites, rid];
        }),
      toggleFavouriteDish: (rid, did) =>
        set((s) => {
          const key=favouriteDishKey(rid,did);
          s.favouriteDishes=s.favouriteDishes.includes(key)?s.favouriteDishes.filter(x=>x!==key):[...s.favouriteDishes,key];
        }),

      addToCart: (rid, dish, opts) => {
        const c = get().cart;
        if (c.restaurantId && c.restaurantId !== rid && c.lines.length) return false;
        set((s) => {
          const line = lineFor(dish, opts);
          s.cart.restaurantId = rid;
          const existing = s.cart.lines.find((l) => l.key === line.key);
          if (existing) existing.qty++;
          else s.cart.lines.push(line);
        });
        return true;
      },
      replaceCartWith: (rid, dish, opts) =>
        set((s) => {
          s.cart = { restaurantId: rid, lines: [lineFor(dish, opts)] };
          s.coupon = null;
        }),
      changeQty: (key, delta) =>
        set((s) => {
          const l = s.cart.lines.find((x) => x.key === key);
          if (!l) return;
          l.qty += delta;
          s.cart.lines = s.cart.lines.filter((x) => x.qty > 0);
          if (!s.cart.lines.length) s.cart.restaurantId = null;
        }),
      clearCart: () => set((s) => void (s.cart = { restaurantId: null, lines: [] })),
      applyCoupon: (code) => set((s) => void (s.coupon = code)),
      setTip: (n) => set((s) => void (s.tip = n)),
      toggleDonate: () => set((s) => void (s.donate = !s.donate)),

      placeOrder: ({ payment, instructions, note, scheduledFor }) => {
        const s = get();
        const r = restaurantById(s.cart.restaurantId!)!;
        const bill = computeBill(s);
        const addr = s.addresses.find((a) => a.id === s.addressId);
        if (!addr || !r || !isRestaurantServiceable(addr,r.id)) {
          throw new Error('Choose a delivery address served by this restaurant.');
        }
        const id = s.nextOrderId;
        const order: CustomerOrder = {
          id,
          restaurantId: r.id,
          restaurantName: r.name,
          lines: s.cart.lines.map((l) => ({ ...l })),
          bill,
          payment,
          address: `${addr.label}: ${addr.line}, ${locationLabel(addr)}`,
          instructions,
          note,
          placedAt: Date.now(),
          scheduledFor,
          // TODO(api): the server generates this and stores only a hash for the rider check.
          handoverCode: String(1000 + Math.floor(Math.random() * 9000)),
          rider: pick(RIDERS),
        };
        set((d) => {
          d.orders.unshift(order);
          d.nextOrderId++;
          d.cart = { restaurantId: null, lines: [] };
          d.coupon = null;
          d.tip = 0;
          d.donate = false;
          if (payment === 'wallet') d.wallet = Math.max(0, d.wallet - bill.total);
        });
        return id;
      },
      cancelOrder: (id) =>
        set((s) => {
          const o = s.orders.find((x) => x.id === id);
          if (!o) return;
          o.cancelled = true;
          if (o.payment !== 'cod') s.wallet += o.bill.total; // instant refund to Swad Money in the demo
        }),
      rateOrder: (id, food, rider, text) =>
        set((s) => {
          const o = s.orders.find((x) => x.id === id);
          if (o) o.rating = { food, rider, text };
        }),
      reorder: (id) =>
        set((s) => {
          const o = s.orders.find((x) => x.id === id);
          if (!o) return;
          s.cart = { restaurantId: o.restaurantId, lines: o.lines.map((l) => ({ ...l })) };
        }),
      joinMembership: () => set((s) => void (s.member = true)),
      addMoney: (n) => set((s) => void (s.wallet += n)),
      addRecentSearch: (q) =>
        set((s) => {
          s.recentSearches = [q, ...s.recentSearches.filter((x) => x.toLowerCase() !== q.toLowerCase())].slice(0, 6);
        }),
      markNotificationsRead: () => set((s) => void s.notifications.forEach((n) => (n.read = true))),
    })),
    {
      name: 'swad_customer_v1', ...(CONNECTED ? {storage:createJSONStorage(()=>({getItem:()=>null,setItem:()=>{},removeItem:()=>{}}))} : {}),
      version: 2,
      migrate: (persisted) => {
        const old=(persisted??{}) as Partial<CustomerData>;
        const addresses=(old.addresses??DEFAULTS.addresses).map(a=>({...a,...knownLocation(a)}));
        const city=canonicalCity(old.city??DEFAULTS.city);
        const active=addresses.find(a=>a.id===old.addressId && canonicalCity(a.city)===city);
        const deliveryLocation=knownLocation(active??old.deliveryLocation??{city,area:''});
        return {...DEFAULTS,...old,addresses,city:deliveryLocation.city,
          addressId:active?.id??'',deliveryLocation,favouriteDishes:old.favouriteDishes??[]};
      },
    },
  ),
);

export function applyConnectedState(snapshot:ServerState, initial:boolean) {

  const {catalogue,deliveryZones,legacyClosedZones,...remote}=snapshot;
  DELIVERY_ZONES.splice(0,DELIVERY_ZONES.length,...(Array.isArray(deliveryZones)?deliveryZones as typeof DELIVERY_ZONES:[]));
  LEGACY_CLOSED_ZONES.splice(0,LEGACY_CLOSED_ZONES.length,...(Array.isArray(legacyClosedZones)?legacyClosedZones as string[]:[]));
  if(Array.isArray(catalogue)) RESTAURANTS.splice(0,RESTAURANTS.length,...catalogue as import('../types').Restaurant[]);
  const before=useCustomer.getState();
  const next=remote as Partial<CustomerData>;
  const addr=next.addresses?.find(a=>a.id===next.addressId);
  // Selected saved address is authoritative; local city browsing is deliberately not persisted.
  const loc=addr && (initial||next.addressId!==before.addressId) ? {deliveryLocation:knownLocation(addr),city:knownLocation(addr).city} : {};
  useCustomer.setState({...next,...loc,...(initial?{cart:{restaurantId:null,lines:[]},coupon:null,tip:0,donate:false}:{}),signedOut:false});
}
export function resetConnectedState(){RESTAURANTS.splice(0);DELIVERY_ZONES.splice(0);LEGACY_CLOSED_ZONES.splice(0);useCustomer.setState({...DEFAULTS,foodPreference:null,addresses:[],addressId:'',orders:[],favourites:[],favouriteDishes:[],cart:{restaurantId:null,lines:[]},wallet:0,notifications:[],signedOut:true});}
if(CONNECTED){
  connected.setViewContext(initial=>{
    const s=useCustomer.getState();
    return {...(!initial?{city:s.deliveryLocation.city}:{}),...(s.cart.restaurantId?{cart_restaurant:s.cart.restaurantId}:{})};
  });
  useCustomer.setState({
    signOut:()=>{void connected.signOut();},
    signIn:()=>{},
    removeAddress:(...args:Parameters<Actions['removeAddress']>)=>connected.send('removeAddress',...args),
    toggleFavourite:(...args:Parameters<Actions['toggleFavourite']>)=>connected.send('toggleFavourite',...args),
    toggleFavouriteDish:(...args:Parameters<Actions['toggleFavouriteDish']>)=>connected.send('toggleFavouriteDish',...args),
    cancelOrder:(...args:Parameters<Actions['cancelOrder']>)=>connected.send('cancelOrder',...args),
    rateOrder:(...args:Parameters<Actions['rateOrder']>)=>connected.send('rateOrder',...args),
    markNotificationsRead:(...args:Parameters<Actions['markNotificationsRead']>)=>connected.send('markNotificationsRead',...args),

    selectLocation:(location)=>{const next=knownLocation(location);useCustomer.setState({deliveryLocation:next,city:next.city,addressId:''});connected.send('selectLocation',next);},
    addAddress:(a)=>connected.send('addAddress',{...a,...knownLocation(a)}),
    selectAddress:(id)=>connected.send('selectAddress',id),
    placeOrder:async (o)=>{
      const s=useCustomer.getState();
      const id=await connected.command('placeOrder',[{restaurant_id:s.cart.restaurantId,address_id:s.addressId,lines:s.cart.lines,coupon:s.coupon,tip:s.tip,donate:s.donate,payment:o.payment,instructions:o.instructions,note:o.note,scheduledFor:o.scheduledFor,expected_total:o.expectedTotal,idempotency:o.idempotency}]);
      useCustomer.setState({cart:{restaurantId:null,lines:[]},coupon:null,tip:0,donate:false});
      return Number(id);
    },
    joinMembership:()=>{},addMoney:()=>{},
  });
}
