import { HOUR, MINUTE, type OrderStatus } from '@swad/shared';
import type { AdminData, Customer, Order, Restaurant, Rider, Ticket } from '../types';

/** Demo data used until the backend exists. Delete once the API is wired up. */
export function createSeed(now = Date.now()): AdminData {
  const rests: Restaurant[] = (
    [
      ['Bezawada Biryani House', 'Benz Circle', 'approved'],
      ['Tiffin Tales', 'Labbipet', 'approved'],
      ['Spice Route', 'Governorpet', 'pending'],
      ['Wok Street', 'MG Road', 'pending'],
      ['Dosa Corner', 'Patamata', 'approved'],
      ['Kebab Hub', 'Auto Nagar', 'suspended'],
    ] as const
  ).map((x, i) => ({ id: i + 1, n: x[0], area: x[1], status: x[2], comm: 20, fssai: i !== 3, rating: (3.8 + i * 0.2).toFixed(1) }));

  const riders: Rider[] = (
    [
      ['Ravi Kumar', 'Bike', 'verified', true, 0],
      ['Suresh B.', 'Bike', 'verified', true, 420],
      ['Anil T.', 'Scooter', 'pending', false, 0],
      ['Mahesh P.', 'Bike', 'verified', false, 150],
      ['Divya S.', 'Scooter', 'pending', false, 0],
      ['Naveen R.', 'Bike', 'suspended', false, 980],
    ] as const
  ).map((x, i) => ({
    id: i + 1,
    n: x[0],
    veh: x[1],
    kyc: x[2],
    on: x[3],
    cash: x[4],
    docs: x[2] === 'pending' ? 'Under review' : 'Verified',
    deliv: x[2] === 'verified' ? 40 : 0,
  }));

  const custs: Customer[] = (
    [
      ['Ananya R.', 12, 5400],
      ['Kiran P.', 7, 2900],
      ['Meghana S.', 21, 9800],
      ['Rahul V.', 3, 1100],
      ['Sneha G.', 9, 4100],
      ['Vamsi K.', 1, 260],
    ] as const
  ).map((x, i) => ({ id: i + 1, n: x[0], orders: x[1], spend: x[2], blocked: false }));

  const cycle: OrderStatus[] = ['placed', 'accepted', 'ready', 'picked', 'delivered', 'delivered', 'delivered', 'delivered', 'delivered', 'cancelled', 'delivered', 'rejected'];
  const orders: Order[] = Array.from({ length: 24 }, (_, i) => {
    const st = cycle[i % cycle.length];
    const sub = 180 + ((i * 97) % 420);
    const placedAt = now - (i * 37 + 8) * MINUTE;
    const ev: [OrderStatus, number][] = st === 'placed' ? [['placed', placedAt]] : [[st, now - (i * 37 + 2) * MINUTE], ['placed', placedAt]];
    return {
      id: 3001 + i,
      cust: custs[i % 6].n,
      rest: [1, 2, 5, 1, 2][i % 5],
      rider: st === 'delivered' || st === 'picked' ? [1, 2, 4][i % 3] : null,
      st,
      sub,
      fee: 30,
      total: sub + 30,
      pay: i % 3 ? 'online' : 'cod',
      at: placedAt,
      ev,
    };
  });

  const tickets: Ticket[] = (
    [
      ['Restaurant', 'Bezawada Biryani House', 'Payout for last week looks short', 'open'],
      ['Rider', 'Suresh B.', 'Customer not answering, order #3004', 'open'],
      ['Customer', 'Meghana S.', 'Food arrived cold, asking refund for #3011', 'open'],
      ['Rider', 'Divya S.', 'Document upload failed', 'open'],
      ['Restaurant', 'Tiffin Tales', 'Change my commission query', 'resolved'],
    ] as const
  ).map((x, i) => ({ id: i + 1, who: x[0], name: x[1], msg: x[2], st: x[3], at: now - HOUR * (2 + (x[1].length % 9)) }));

  return {
    theme: typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
    signedOut: false,
    set: {
      comm: 20,
      gst: 18,
      fee: 30,
      base: 30,
      perkm: 7,
      peak: 20,
      peakFrom: '18:00',
      peakTo: '24:00',
      minOrder: 99,
      radius: 5,
      slabs: [
        [5, 50],
        [8, 120],
        [12, 250],
      ],
      zones: { 'Benz Circle': true, Labbipet: true, Governorpet: true, 'MG Road': true, Patamata: true, 'Auto Nagar': false },
    },
    rests,
    riders,
    custs,
    orders,
    tickets,
    admins: [
      { id: 1, n: 'You', r: 'Super admin' },
      { id: 2, n: 'Priya (Ops)', r: 'Operations' },
      { id: 3, n: 'Arjun (Support)', r: 'Support' },
    ],
    log: [],
    paid: {},
  };
}
