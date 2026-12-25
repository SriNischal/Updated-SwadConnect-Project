import { connected, CONNECTED } from '../services/connected';
import type { ServerState } from '@swad/shared';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { DAY, MINUTE, inr, pick, riderPay } from '@swad/shared';
import { ACTIVE, CUSTOMERS, DEFAULT_DATA, RESTAURANTS, STATUS_LABEL, ZONES } from '../data/constants';
import type { DeliveryStatus, DocKey, RiderData, RiderProfile } from '../types';

/**
 * Client-side store (persisted to localStorage). Actions that can fail return
 * the message to show in a toast. When the API is ready, keep the action names
 * and call src/services/rider.service.ts from them.
 */
interface Actions {
  toggleTheme: () => void;
  signOut: () => void;
  signIn: () => void;
  setShift: (v: RiderData['shift']) => void;
  toggleOnline: () => string;
  createTestRequest: () => string;
  accept: (id: number) => string;
  reject: (id: number) => string;
  step: (id: number, to: DeliveryStatus) => string;
  deliver: (id: number, code: string) => string;
  deposit: () => string;
  uploadDoc: (k: DocKey) => void;
  verifyAll: () => void;
  saveProfile: (p: RiderProfile) => void;
  addTicket: (subject: string, message: string) => void;
}

export type RiderState = RiderData & Actions;

export const isVerified = (s: RiderData) => CONNECTED ? s.kycStatus==="verified" : Object.values(s.docs).every((v) => v === 2);
export const activeDelivery = (s: RiderData) => s.orders.find((o) => ACTIVE.includes(o.st));

export function riderStats(s: RiderData) {
  const done = s.orders.filter((o) => o.st === 'done');
  const today = done.filter((o) => Date.now() - o.at < DAY);
  const week = done.filter((o) => Date.now() - o.at < 7 * DAY);
  const mins = s.mins + (s.online ? (Date.now() - s.since) / MINUTE : 0);
  return {
    today: s.earningsSummary?.today??today.reduce((a, o) => a + o.pay.t, 0),
    week: s.earningsSummary?.week??week.reduce((a, o) => a + o.pay.t, 0),
    n: s.earningsSummary?.n??today.length,
    hrs: (mins / 60).toFixed(1),
    active: activeDelivery(s),
    requests: s.orders.filter((o) => o.st === 'req'),
  };
}

export const useRider = create<RiderState>()(
  persist(
    immer((set, get) => ({
      ...DEFAULT_DATA,

      toggleTheme: () => set((s) => void (s.theme = s.theme === 'dark' ? 'light' : 'dark')),
      signOut: () => set((s) => void (s.signedOut = true)),
      signIn: () => set((s) => void (s.signedOut = false)),
      setShift: (v) => set((s) => void (s.shift = v)),

      toggleOnline: () => {
        const s = get();
        if (!s.online) {
          if (!isVerified(s)) return 'Verify your documents first';
          set((d) => {
            d.online = true;
            d.since = Date.now();
          });
          return 'You are online';
        }
        if (activeDelivery(s)) return 'Finish your current delivery first';
        set((d) => {
          d.mins += (Date.now() - d.since) / MINUTE;
          d.orders = d.orders.filter((x) => x.st !== 'req');
          d.online = false;
        });
        return 'You are offline';
      },

      createTestRequest: () => {
        if (get().orders.filter((x) => x.st === 'req').length >= 3) return 'Accept or reject current requests first';
        set((d) => {
          const [rest, ra] = pick(RESTAURANTS);
          const pk = +(0.8 + Math.random() * 3).toFixed(1);
          const dr = +(1 + Math.random() * 5).toFixed(1);
          const cod = Math.random() < 0.4;
          d.orders.push({
            id: d.nid++,
            st: 'req',
            rest,
            ra,
            cust: pick(CUSTOMERS),
            ca: pick(ZONES)[0],
            pk,
            dr,
            pay: riderPay(pk + dr, new Date(), Math.random() < 0.3 ? 10 : 0),
            cod,
            amt: cod ? 150 + Math.floor(Math.random() * 400) : 0,
            otp: String(1000 + Math.floor(Math.random() * 9000)),
            at: Date.now(),
          });
        });
        return 'New delivery request';
      },

      accept: (id) => {
        if (activeDelivery(get())) return 'Finish your current delivery first';
        set((d) => {
          const o = d.orders.find((x) => x.id === id);
          if (o) o.st = 'toRest';
        });
        return 'Accepted. Head to the restaurant';
      },
      reject: (id) => {
        set((d) => {
          const o = d.orders.find((x) => x.id === id);
          if (o) o.st = 'rejected';
          d.rej++;
        });
        return get().rej > 1 ? 'Rejected. Daily bonus at risk' : 'Request rejected';
      },
      step: (id, to) => {
        set((d) => {
          const o = d.orders.find((x) => x.id === id);
          if (o) o.st = to;
        });
        return STATUS_LABEL[to];
      },
      deliver: (id, code) => {
        const o = get().orders.find((x) => x.id === id);
        if (!o) return 'Order not found';
        // TODO(api): the server verifies the code; the client never knows it.
        if (code.trim() !== o.otp) return 'Code does not match. Ask the customer again.';
        set((d) => {
          const x = d.orders.find((y) => y.id === id)!;
          x.st = 'done';
          x.at = Date.now();
          if (x.cod) d.cash += x.amt;
        });
        return `Delivered. ${inr(o.pay.t)} added`;
      },
      deposit: () => {
        const amount = get().cash;
        set((d) => void (d.cash = 0));
        return `${inr(amount)} deposited`;
      },

      uploadDoc: (k) => set((d) => void (d.docs[k] = 1)),
      verifyAll: () =>
        set((d) => {
          (Object.keys(d.docs) as DocKey[]).forEach((k) => (d.docs[k] = 2));
        }),
      saveProfile: (p) => set((d) => void (d.p = p)),
      addTicket: (subject, message) => set((d) => void d.tickets.push({ id: Date.now(), s: subject, m: message })),
    })),
    { name: 'swad_rider_v2', version: 1, ...(CONNECTED ? {storage:createJSONStorage(()=>({getItem:()=>null,setItem:()=>{},removeItem:()=>{}}))} : {}) },
  ),
);

export function applyConnectedState(snapshot:ServerState, initial:boolean) {
  useRider.setState(snapshot as Partial<RiderData>);
}
export function resetConnectedState(){useRider.setState({signedOut:true});}
if(CONNECTED){
  useRider.setState({
    signOut:()=>{void connected.signOut();},
    signIn:()=>{},
    setShift:(...args:Parameters<Actions['setShift']>)=>connected.send('setShift',...args),
    uploadDoc:(...args:Parameters<Actions['uploadDoc']>)=>connected.send('uploadDoc',...args),
    saveProfile:(...args:Parameters<Actions['saveProfile']>)=>connected.send('saveProfile',...args),
    addTicket:(...args:Parameters<Actions['addTicket']>)=>connected.send('addTicket',...args),
    toggleOnline:(...args:Parameters<Actions['toggleOnline']>)=>connected.submit('toggleOnline',...args),
    accept:(...args:Parameters<Actions['accept']>)=>connected.submit('accept',...args),
    reject:(...args:Parameters<Actions['reject']>)=>connected.submit('reject',...args),
    step:(...args:Parameters<Actions['step']>)=>connected.submit('step',...args),
    deposit:(...args:Parameters<Actions['deposit']>)=>connected.submit('deposit',...args),
    deliver:(id,code)=>connected.submit('deliver',id,code),
    verifyAll:()=>{},createTestRequest:()=> 'Live orders are received from SwadConnect',
  });
}
