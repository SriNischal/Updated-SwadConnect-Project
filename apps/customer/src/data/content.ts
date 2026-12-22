import type { FaqGroup } from '@swad/shared';
import type { Address, Notification } from '../types';
import { img, type ImgKey } from './images';

/** Cravings rail. `match` filters kitchens by cuisine or dish name. */
export const CRAVINGS: { label: string; img: ImgKey; match: string }[] = [
  { label: 'Biryani', img: 'biryaniBowl', match: 'biryani' },
  { label: 'Butter chicken', img: 'butterChicken', match: 'butter chicken' },
  { label: 'Momos', img: 'momos', match: 'momos' },
  { label: 'South Indian', img: 'dosa', match: 'south indian' },
  { label: 'Thali', img: 'thali', match: 'thali' },
  { label: 'North Indian', img: 'curryNaan', match: 'north indian' },
  { label: 'Paneer', img: 'paneerPlatter', match: 'paneer' },
  { label: 'High protein', img: 'tikkaMasala', match: 'high protein' },
  { label: 'Breakfast', img: 'southPlatter', match: 'tiffins' },
];
export const cravingImg = (k: ImgKey) => img(k, 200);

export interface Coupon {
  code: string;
  title: string;
  detail: string;
  min: number;
  apply: (itemTotal: number, firstOrder: boolean) => number; // discount in ₹, 0 = not eligible
  firstOrderOnly?: boolean;
}

export const COUPONS: Coupon[] = [
  {
    code: 'SWAD50',
    title: '50% off your first order',
    detail: 'Up to ₹100 off on orders above ₹199. New users only.',
    min: 199,
    firstOrderOnly: true,
    apply: (t, first) => (first && t >= 199 ? Math.min(100, Math.round(t * 0.5)) : 0),
  },
  { code: 'FEAST60', title: '₹60 off', detail: 'On orders above ₹399.', min: 399, apply: (t) => (t >= 399 ? 60 : 0) },
  { code: 'UPI25', title: '₹25 off with UPI', detail: 'Pay with any UPI app on orders above ₹249.', min: 249, apply: (t) => (t >= 249 ? 25 : 0) },
];

export const PROMOS = [
  { icon: 'sparkle', title: 'Late-night cravings till 2 AM', sub: (city: string) => `${city} · today`, hot: true },
  { icon: 'ticket', title: '50% off your first order', sub: () => 'Use code SWAD50 on orders above ₹199' },
  { icon: 'rupee', title: 'Free delivery all week', sub: () => 'On every order above ₹299, no code needed' },
] as const;

export const FREE_DELIVERY_ABOVE = 299;
export const DELIVERY_FEE = 35;
export const PLATFORM_FEE = 6;
export const PACKAGING_FEE = 20;
export const GST_ON_FOOD = 5;
export const DONATION = 3;
export const MEMBERSHIP_PRICE = 149;

export const INSTRUCTIONS = ['Avoid calling', 'Leave at the door', "Don't ring the bell", 'Pet at home', 'Directions to reach'];

export const PAYMENT_METHODS = [
  { id: 'upi-gpay', group: 'UPI', label: 'Google Pay UPI' },
  { id: 'upi-phonepe', group: 'UPI', label: 'PhonePe UPI' },
  { id: 'upi-paytm', group: 'UPI', label: 'Paytm UPI' },
  { id: 'upi-id', group: 'UPI', label: 'Pay with any UPI ID' },
  { id: 'card', group: 'Cards', label: 'Credit or debit card' },
  { id: 'wallet', group: 'Wallet', label: 'Swad Money' },
  { id: 'cod', group: 'Pay on delivery', label: 'Cash or UPI at the door' },
];

export const RIDERS = [
  { name: 'Ravi Kumar', vehicle: 'Bike · DL 3S AB 2045', rating: 4.8 },
  { name: 'Suresh B.', vehicle: 'Bike · TS 09 EK 7781', rating: 4.7 },
  { name: 'Mahesh P.', vehicle: 'Scooter · AP 16 CX 3302', rating: 4.9 },
];

export const DEFAULT_ADDRESSES: Address[] = [
  { id: 'a1', label: 'Home', line: 'Flat 302, Green Park Residency', area: 'Hauz Khas', city: 'Delhi NCR' },
  { id: 'a2', label: 'Work', line: 'Tower B, 5th floor, Cyber City', area: 'Gurugram Sector 24', city: 'Delhi NCR' },
];

export const DEFAULT_NOTIFICATIONS = (now: number): Notification[] => [
  { id: 1, title: 'Weekend biryani fest 🍛', body: 'Up to 20% off at top biryani kitchens till Sunday.', at: now - 2 * 36e5, read: false },
  { id: 2, title: 'Swad One: free delivery', body: 'Members save ₹35 on every order above ₹149.', at: now - 26 * 36e5, read: false },
  { id: 3, title: 'Rate your last order', body: 'Tell us how Udupi Swad did. It takes 10 seconds.', at: now - 3 * 864e5, read: true },
];

export const FAQ: FaqGroup[] = [
  [
    'Orders and delivery',
    [
      ['Where is my order?', 'Open Orders and tap the live order to see each step, your rider and the estimated arrival time.'],
      ['Why do I have a 4-digit delivery code?', 'Share it with the rider only when you receive your food. It confirms the order reached the right person.'],
      ['Can I schedule an order?', 'Yes. At checkout choose Schedule and pick a time slot later today or tomorrow.'],
      ['Can I cancel?', 'You can cancel free of charge within 60 seconds of placing the order. After that, the kitchen has started cooking.'],
    ],
  ],
  [
    'Payments and refunds',
    [
      ['Which payment methods work?', 'UPI apps, any UPI ID, credit and debit cards, Swad Money, and pay on delivery.'],
      ['When will I get my refund?', 'Refunds to Swad Money are instant. Refunds to UPI or cards take 3 to 5 working days.'],
      ['What are the platform and packaging fees?', 'A small platform fee supports the app. Packaging is charged by the restaurant. Both are shown in the bill before you pay.'],
    ],
  ],
  [
    'Account',
    [
      ['What is Veg mode?', 'Veg mode hides non-veg and egg dishes and shows only kitchens that serve vegetarian food.'],
      ['What is Swad One?', 'A membership with free delivery above ₹149, extra discounts at partner kitchens and no surge fee in rain.'],
      ['How do I change the language?', 'Use the language button at the top of the page. English, Hindi and Telugu are available.'],
    ],
  ],
];
