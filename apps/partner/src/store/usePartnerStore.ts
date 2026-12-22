import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { immer } from 'zustand/middleware/immer';
import { DAY, pick, type OrderStatus } from '@swad/shared';
import { DEFAULT_DATA, DEMO_CUSTOMERS, DEMO_NOTES, DEMO_REVIEWS, STATUS_LABEL } from '../data/constants';
import type { AdCampaign, Dish, Offer, PartnerData, RestaurantProfile, StaffMember } from '../types';

/**
 * Client-side store (persisted to localStorage). When the API is ready, keep
 * the action names and call src/services/partner.service.ts from them.
 */
interface Actions {
  toggleTheme: () => void;
  signOut: () => void;
  signIn: () => void;
  setAccepting: (v: boolean) => void;
  setReopen: (v: string) => void;
  toggleAuto: () => void;
  toggleApproved: () => void;
  placeTestOrder: () => string;
  moveOrder: (id: number, to: OrderStatus) => string;
  acceptOrder: (id: number, eta: number) => void;
  rejectOrder: (id: number, why: string) => void;
  addSection: (name: string) => void;
  removeSection: (name: string) => void;
  saveDish: (d: Dish) => void;
  deleteDish: (id: number) => void;
  snoozeDish: (id: number, until: string) => void;
  restockDish: (id: number) => void;
  importDishes: (rows: Omit<Dish, 'id'>[]) => void;
  replyReview: (oid: number, text: string) => void;
  addOffer: (o: Omit<Offer, 'id' | 'on'>) => void;
  toggleOffer: (id: number) => void;
  deleteOffer: (id: number) => void;
  addAd: (a: Omit<AdCampaign, 'id' | 'on'>) => void;
  toggleAd: (id: number) => void;
  deleteAd: (id: number) => void;
  addStaff: (s: Omit<StaffMember, 'id'>) => void;
  deleteStaff: (id: number) => void;
  addTicket: (subject: string, message: string) => void;
  saveProfile: (p: RestaurantProfile) => void;
  setLeave: (date: string) => void;
}

export type PartnerState = PartnerData & Actions;

export function partnerStats(s: PartnerData) {
  const O = s.orders;
  const del = O.filter((o) => o.st === 'delivered');
  const today = del.filter((o) => Date.now() - o.at < DAY);
  const week = del.filter((o) => Date.now() - o.at < 7 * DAY);
  const net = (a: typeof O) => a.reduce((x, o) => x + o.sub * (1 - s.commission / 100), 0);
  const recv = O.length;
  const acc = O.filter((o) => o.st !== 'placed' && o.st !== 'rejected').length;
  const canc = O.filter((o) => o.st === 'rejected' || o.st === 'cancelled').length;
  const prep = O.filter((o) => o.prep).map((o) => o.prep!);
  return {
    today: net(today),
    week: net(week),
    del: today.length,
    placed: O.filter((o) => Date.now() - o.at < DAY).length,
    live: O.filter((o) => !['delivered', 'rejected', 'cancelled'].includes(o.st)).length,
    newc: O.filter((o) => o.st === 'placed').length,
    acc: recv ? Math.round((acc / recv) * 100) : 0,
    canc: recv ? Math.round((canc / recv) * 100) : 0,
    prep: prep.length ? Math.round(prep.reduce((a, b) => a + b, 0) / prep.length) : null,
    aov: del.length ? del.reduce((x, o) => x + o.sub, 0) / del.length : 0,
    rating: s.reviews.length ? (s.reviews.reduce((x, r) => x + r.r, 0) / s.reviews.length).toFixed(1) : '4.2',
  };
}

export const usePartner = create<PartnerState>()(
  persist(
    immer((set, get) => ({
      ...DEFAULT_DATA,

      toggleTheme: () => set((s) => void (s.theme = s.theme === 'dark' ? 'light' : 'dark')),
      signOut: () => set((s) => void (s.signedOut = true)),
      signIn: () => set((s) => void (s.signedOut = false)),
      setAccepting: (v) => set((s) => void (s.accepting = v)),
      setReopen: (v) => set((s) => void (s.reopen = v)),
      toggleAuto: () => set((s) => void (s.auto = !s.auto)),
      toggleApproved: () => set((s) => void (s.approved = !s.approved)),

      placeTestOrder: () => {
        const inStock = get().dishes.filter((x) => x.on);
        if (!inStock.length) return 'Add an in-stock dish first';
        const auto = get().auto;
        set((s) => {
          const d = pick(inStock);
          const q = 1 + Math.floor(Math.random() * 2);
          s.orders.push({
            id: s.nid++,
            cust: pick(DEMO_CUSTOMERS),
            items: `${q} × ${d.n}`,
            sub: d.price * q,
            st: auto ? 'accepted' : 'placed',
            at: Date.now(),
            acc: auto ? Date.now() : 0,
            eta: auto ? 15 : 0,
            note: pick(DEMO_NOTES),
          });
        });
        return auto ? 'Order auto-accepted' : 'New order received';
      },

      moveOrder: (id, to) => {
        set((s) => {
          const o = s.orders.find((x) => x.id === id);
          if (!o) return;
          o.st = to;
          if (to === 'accepted') o.acc = Date.now();
          if (to === 'ready' && o.acc) o.prep = Math.max(1, Math.round((Date.now() - o.acc) / 60000));
          if (to === 'delivered') s.reviews.push({ r: 3 + Math.floor(Math.random() * 3), t: pick(DEMO_REVIEWS), cust: o.cust, oid: o.id });
        });
        return `Order #${id} ${STATUS_LABEL[to].toLowerCase()}`;
      },
      acceptOrder: (id, eta) =>
        set((s) => {
          const o = s.orders.find((x) => x.id === id);
          if (!o) return;
          o.st = 'accepted';
          o.acc = Date.now();
          o.eta = eta;
        }),
      rejectOrder: (id, why) =>
        set((s) => {
          const o = s.orders.find((x) => x.id === id);
          if (!o) return;
          o.st = 'rejected';
          o.why = why;
        }),

      addSection: (name) => set((s) => void (!s.sections.includes(name) && s.sections.push(name))),
      removeSection: (name) =>
        set((s) => {
          s.sections = s.sections.filter((x) => x !== name);
          s.dishes.forEach((d) => d.sec === name && (d.sec = ''));
        }),
      saveDish: (d) =>
        set((s) => {
          const i = s.dishes.findIndex((x) => x.id === d.id);
          if (i >= 0) s.dishes[i] = d;
          else s.dishes.push({ ...d, id: Date.now() });
        }),
      deleteDish: (id) => set((s) => void (s.dishes = s.dishes.filter((x) => x.id !== id))),
      snoozeDish: (id, until) =>
        set((s) => {
          const d = s.dishes.find((x) => x.id === id);
          if (!d) return;
          d.on = false;
          d.until = until;
        }),
      restockDish: (id) =>
        set((s) => {
          const d = s.dishes.find((x) => x.id === id);
          if (!d) return;
          d.on = true;
          d.until = '';
        }),
      importDishes: (rows) =>
        set((s) => {
          const base = Date.now();
          rows.forEach((r, i) => {
            if (r.sec && !s.sections.includes(r.sec)) s.sections.push(r.sec);
            s.dishes.push({ ...r, id: base + i });
          });
        }),

      replyReview: (oid, text) =>
        set((s) => {
          const r = s.reviews.find((x) => x.oid === oid);
          if (r) r.reply = text;
        }),

      addOffer: (o) => set((s) => void s.offers.push({ ...o, id: Date.now(), on: true })),
      toggleOffer: (id) => set((s) => void s.offers.forEach((o) => o.id === id && (o.on = !o.on))),
      deleteOffer: (id) => set((s) => void (s.offers = s.offers.filter((o) => o.id !== id))),
      addAd: (a) => set((s) => void s.ads.push({ ...a, id: Date.now(), on: true })),
      toggleAd: (id) => set((s) => void s.ads.forEach((a) => a.id === id && (a.on = !a.on))),
      deleteAd: (id) => set((s) => void (s.ads = s.ads.filter((a) => a.id !== id))),
      addStaff: (m) => set((s) => void s.staff.push({ ...m, id: Date.now() })),
      deleteStaff: (id) => set((s) => void (s.staff = s.staff.filter((m) => m.id !== id))),
      addTicket: (subject, message) => set((s) => void s.tickets.push({ id: Date.now(), s: subject, m: message, at: Date.now() })),
      saveProfile: (p) => set((s) => void (s.p = p)),
      setLeave: (date) => set((s) => void (s.leave = date)),
    })),
    { name: 'swad_partner_v2', version: 1 },
  ),
);
