import { connected, CONNECTED } from '../services/connected';
import type { ServerState } from '@swad/shared';
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { inr } from '@swad/shared';
import { createSeed } from '../data/seed';
import type { AdminData, NumericSetting } from '../types';

/**
 * Client-side store. Today it is the "database" (persisted to localStorage).
 * When the API is ready, keep the action names and replace their bodies with
 * calls from src/services/*, then put the server response into state.
 */
interface Actions {
  toggleTheme: () => void;
  signOut: () => void;
  signIn: () => void;
  resetDemo: () => void;
  cancelOrder: (id: number, reason: string) => void;
  assignRider: (orderId: number, riderId: number) => void;
  approveRestaurant: (id: number) => void;
  suspendRestaurant: (id: number) => void;
  setCommission: (id: number, pct: number) => void;
  verifyRider: (id: number) => void;
  suspendRider: (id: number) => void;
  collectCash: (id: number) => void;
  toggleBlockCustomer: (id: number) => void;
  markPaid: (key: string, name: string) => void;
  replyTicket: (id: number, text: string) => void;
  resolveTicket: (id: number) => void;
  toggleZone: (zone: string) => void;
  setSetting: (key: NumericSetting, value: number) => void;
  saveSettings: () => void;
  addAdmin: (name: string, role: string) => void;
  removeAdmin: (id: number) => void;
}

export type AdminState = AdminData & Actions;

const entry = (a: string) => ({ t: Date.now(), a });

export const useAdmin = create<AdminState>()(
  persist(
    immer((set) => ({
      ...createSeed(),

      toggleTheme: () => set((s) => void (s.theme = s.theme === 'dark' ? 'light' : 'dark')),
      signOut: () => set((s) => void (s.signedOut = true)),
      signIn: () => set((s) => void (s.signedOut = false)),
      resetDemo: () => set(() => createSeed()),

      cancelOrder: (id, reason) =>
        set((s) => {
          const o = s.orders.find((x) => x.id === id);
          if (!o) return;
          o.st = 'cancelled';
          o.ev.unshift(['cancelled', Date.now()]);
          s.log.unshift(entry(`Cancelled order #${id} (${reason})${o.pay === 'online' ? `, refunded ${inr(o.total)}` : ''}`));
        }),
      assignRider: (orderId, riderId) =>
        set((s) => {
          const o = s.orders.find((x) => x.id === orderId);
          const r = s.riders.find((x) => x.id === riderId);
          if (!o || !r) return;
          o.rider = riderId;
          s.log.unshift(entry(`Assigned ${r.n} to order #${o.id}`));
        }),

      approveRestaurant: (id) =>
        set((s) => {
          const r = s.rests.find((x) => x.id === id);
          if (!r) return;
          r.status = 'approved';
          s.log.unshift(entry(`Approved restaurant ${r.n}`));
        }),
      suspendRestaurant: (id) =>
        set((s) => {
          const r = s.rests.find((x) => x.id === id);
          if (!r) return;
          s.log.unshift(entry(`${r.status === 'pending' ? 'Rejected' : 'Suspended'} restaurant ${r.n}`));
          r.status = 'suspended';
        }),
      setCommission: (id, pct) =>
        set((s) => {
          const r = s.rests.find((x) => x.id === id);
          if (!r) return;
          r.comm = Math.min(40, Math.max(0, pct || 0));
          s.log.unshift(entry(`Set commission for ${r.n} to ${r.comm}%`));
        }),

      verifyRider: (id) =>
        set((s) => {
          const r = s.riders.find((x) => x.id === id);
          if (!r) return;
          r.kyc = 'verified';
          r.docs = 'Verified';
          s.log.unshift(entry(`Verified rider ${r.n}`));
        }),
      suspendRider: (id) =>
        set((s) => {
          const r = s.riders.find((x) => x.id === id);
          if (!r) return;
          s.log.unshift(entry(`${r.kyc === 'pending' ? 'Rejected' : 'Suspended'} rider ${r.n}`));
          r.kyc = 'suspended';
          r.on = false;
        }),
      collectCash: (id) =>
        set((s) => {
          const r = s.riders.find((x) => x.id === id);
          if (!r) return;
          s.log.unshift(entry(`Collected ${inr(r.cash)} cash from ${r.n}`));
          r.cash = 0;
        }),

      toggleBlockCustomer: (id) =>
        set((s) => {
          const c = s.custs.find((x) => x.id === id);
          if (!c) return;
          c.blocked = !c.blocked;
          s.log.unshift(entry(`${c.blocked ? 'Blocked' : 'Unblocked'} customer ${c.n}`));
        }),

      markPaid: (key, name) =>
        set((s) => {
          s.paid[key] = true;
          s.log.unshift(entry(`Marked payout paid: ${name}`));
        }),

      replyTicket: (id, text) =>
        set((s) => {
          const t = s.tickets.find((x) => x.id === id);
          if (!t) return;
          t.reply = text;
          s.log.unshift(entry(`Replied to ticket from ${t.name}`));
        }),
      resolveTicket: (id) =>
        set((s) => {
          const t = s.tickets.find((x) => x.id === id);
          if (!t) return;
          t.st = 'resolved';
          s.log.unshift(entry(`Resolved ticket from ${t.name}`));
        }),

      toggleZone: (zone) =>
        set((s) => {
          s.set.zones[zone] = !s.set.zones[zone];
          s.log.unshift(entry(`${s.set.zones[zone] ? 'Opened' : 'Closed'} area ${zone}`));
        }),
      setSetting: (key, value) => set((s) => void (s.set[key] = value)),
      saveSettings: () => set((s) => void s.log.unshift(entry('Updated pricing settings'))),

      addAdmin: (name, role) =>
        set((s) => {
          s.admins.push({ id: Date.now(), n: name, r: role });
          s.log.unshift(entry(`Added admin ${name}`));
        }),
      removeAdmin: (id) =>
        set((s) => {
          const a = s.admins.find((x) => x.id === id);
          s.admins = s.admins.filter((x) => x.id !== id);
          if (a) s.log.unshift(entry(`Removed admin ${a.n}`));
        }),
    })),
    { name: 'swad_admin_v2', version: 1, ...(CONNECTED ? {storage:createJSONStorage(()=>({getItem:()=>null,setItem:()=>{},removeItem:()=>{}}))} : {}) },
  ),
);

export function applyConnectedState(snapshot:ServerState, initial:boolean) {
  useAdmin.setState(snapshot as Partial<AdminData>);
}
export function resetConnectedState(){useAdmin.setState({signedOut:true});}
if(CONNECTED){
  useAdmin.setState({
    signOut:()=>{void connected.signOut();},
    signIn:()=>{},
    cancelOrder:(...args:Parameters<Actions['cancelOrder']>)=>connected.send('cancelOrder',...args),
    assignRider:(...args:Parameters<Actions['assignRider']>)=>connected.send('assignRider',...args),
    approveRestaurant:(...args:Parameters<Actions['approveRestaurant']>)=>connected.send('approveRestaurant',...args),
    suspendRestaurant:(...args:Parameters<Actions['suspendRestaurant']>)=>connected.send('suspendRestaurant',...args),
    setCommission:(...args:Parameters<Actions['setCommission']>)=>connected.send('setCommission',...args),
    verifyRider:(...args:Parameters<Actions['verifyRider']>)=>connected.send('verifyRider',...args),
    suspendRider:(...args:Parameters<Actions['suspendRider']>)=>connected.send('suspendRider',...args),
    collectCash:(...args:Parameters<Actions['collectCash']>)=>connected.send('collectCash',...args),
    toggleBlockCustomer:(...args:Parameters<Actions['toggleBlockCustomer']>)=>connected.send('toggleBlockCustomer',...args),
    markPaid:(...args:Parameters<Actions['markPaid']>)=>connected.send('markPaid',...args),
    replyTicket:(...args:Parameters<Actions['replyTicket']>)=>connected.send('replyTicket',...args),
    resolveTicket:(...args:Parameters<Actions['resolveTicket']>)=>connected.send('resolveTicket',...args),
    toggleZone:(...args:Parameters<Actions['toggleZone']>)=>connected.send('toggleZone',...args),
    setSetting:(...args:Parameters<Actions['setSetting']>)=>connected.send('setSetting',...args),
    saveSettings:(...args:Parameters<Actions['saveSettings']>)=>connected.send('saveSettings',...args),
    addAdmin:(...args:Parameters<Actions['addAdmin']>)=>connected.send('addAdmin',...args),
    removeAdmin:(...args:Parameters<Actions['removeAdmin']>)=>connected.send('removeAdmin',...args),
    resetDemo:()=>{},
  });
}
