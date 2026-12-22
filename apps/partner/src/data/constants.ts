import type { FaqGroup, OrderStatus } from '@swad/shared';
import type { PartnerData } from '../types';

export const DEFAULT_DATA: PartnerData = {
  theme: typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  signedOut: false,
  approved: false,
  accepting: true,
  reopen: '',
  auto: false,
  commission: 20,
  nid: 1001,
  // Placeholder contact details. Real values come from the restaurant's account via the API.
  p: {
    name: 'Spice',
    cuisines: '',
    desc: 'Biryani',
    two: 0,
    cover: '',
    logo: '',
    owner: 'Restaurant Owner',
    phone: '',
    email: '',
    street: 'Suryaraopeta',
    area: 'Suryaraopeta',
    city: 'Vijayawada',
    pin: '520002',
    opens: '',
    closes: '',
    eta: 30,
    fee: 29,
    min: 99,
    banner: '',
    veg: false,
  },
  sections: [],
  dishes: [{ id: 1, n: 'Chicken biryani', price: 250, prep: 15, sec: '', veg: false, best: true, on: true }],
  orders: [],
  reviews: [],
  offers: [],
  ads: [],
  staff: [],
  tickets: [],
  leave: '',
};

export const STATUS_LABEL: Record<OrderStatus, string> = {
  placed: 'New',
  accepted: 'In the kitchen',
  ready: 'Ready for pickup',
  picked: 'On the way',
  delivered: 'Delivered',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export type OrderTab = 'new' | 'kitchen' | 'ready' | 'way' | 'done' | 'cancel' | 'all';
export const ORDER_TABS: [OrderTab, string, OrderStatus[]][] = [
  ['new', 'New', ['placed']],
  ['kitchen', 'In the kitchen', ['accepted']],
  ['ready', 'Ready', ['ready']],
  ['way', 'On the way', ['picked']],
  ['done', 'Delivered', ['delivered']],
  ['cancel', 'Cancelled', ['rejected', 'cancelled']],
  ['all', 'All', []],
];

export const REJECT_REASONS = ['Item out of stock', 'Kitchen is too busy', 'Closing soon', 'Cannot deliver to this address'];
export const PREP_TIMES = [10, 15, 20, 30, 45];
export const SNOOZE: [string, string][] = [
  ['for 1 hour', '1 hour'],
  ['for 2 hours', '2 hours'],
  ['until tomorrow', 'Until tomorrow'],
  ['until I turn it back on', 'Until I turn it back on'],
];
export const DEMO_CUSTOMERS = ['Ananya R.', 'Kiran P.', 'Meghana S.', 'Rahul V.'];
export const DEMO_NOTES = ['Less spicy please', 'No onions', 'Ring the bell once', ''];
export const DEMO_REVIEWS = ['Hot and on time.', 'Great flavour, generous portion.', 'Good, but a little spicy.'];

export const FAQ: FaqGroup[] = [
  [
    'Getting started',
    [
      ['Why is my kitchen pending approval?', 'SwadConnect operations checks every kitchen before customers can order. You can add your menu and complete your profile while you wait.'],
      ['How long does approval take?', 'The app cannot show an exact time. If you have waited a while, use Contact support and choose Account or approval.'],
      ['What should I fill in on my profile?', 'Restaurant name, cuisines, address, contact details, opening hours, delivery time, delivery fee and minimum order. A complete profile helps customers trust your storefront.'],
      ['Can I use the app on more than one device?', 'Not yet. This version saves your data in the browser you are using, so use one device for now.'],
    ],
  ],
  [
    'Orders',
    [
      ['How do I accept an order?', 'Tap Accept on the Orders page or on Overview, then choose how long you need to prepare it.'],
      ['How is prep time used?', 'Delivery partners are sent based on the prep time you choose, so pick a realistic number.'],
      ['Can I reject an order?', 'Yes. Tap Reject and choose a reason, such as an item being out of stock. The customer is refunded.'],
      ['What does each order stage mean?', 'New: waiting for you. In the kitchen: accepted and being cooked. Ready: packed and waiting for the rider. On the way: picked up. Delivered: handed to the customer. Cancelled: rejected or cancelled.'],
      ['How do I mark an order ready?', 'When the food is packed, tap Mark ready on the order so the rider knows to collect it.'],
      ['What is auto-accept?', 'A switch on Overview. When on, new orders are accepted straight away with a 15 minute prep time. Use it if you cannot watch the screen.'],
      ['A customer left a note. Where is it?', 'It shows in orange under the order on both Overview and Orders.'],
      ['Where can I find an older order?', 'Open Orders, choose the All tab, then filter by customer or date.'],
      ['An order was cancelled. Will I be paid for it?', 'No. Cancelled and rejected orders are not part of your payout.'],
      ['The rider is late. What should I do?', 'Use Contact support, choose Order issue and include the order number.'],
    ],
  ],
  [
    'Menu',
    [
      ['How do I add a dish?', 'Open Menu and tap Add dish. Enter a name and price, then optionally a photo, description, sizes, add-ons and serving hours.'],
      ['How do I group dishes into sections?', 'Type a section name on the Menu page and tap Add section. Then pick that section when you add or edit a dish.'],
      ['Can I import my whole menu?', 'Yes. Tap Import from file and choose a CSV file with the columns name, price, prep, section, veg.'],
      ['An item has run out. What do I do?', 'Turn off its stock switch and choose when it will be back: 1 hour, 2 hours, until tomorrow, or until you turn it back on.'],
      ['How do I change a price?', 'Tap the pencil next to the dish, change the price and save.'],
      ['How do I add sizes or add-ons?', 'In the dish form, write one per line as name, price. For example Half, 150 or Extra raita, 20.'],
      ['Can a dish be available only at certain hours?', 'Yes. Set Available from and Available until in the dish form, for example for breakfast items.'],
      ['What does the Bestseller badge do?', 'It highlights a dish to customers. You turn it on or off in the dish form.'],
      ['How do I remove a dish?', 'Tap the bin icon next to it. Use the stock switch instead if it is only out for a while.'],
    ],
  ],
  [
    'Your store',
    [
      ['How do I stop taking orders for a while?', 'On Overview, tap Closed and optionally choose when you will reopen. Tap Accepting orders to start again.'],
      ['How do I take a day off?', 'Open Restaurant profile and set a date under Day off.'],
      ['Where do I set delivery fee and minimum order?', 'Restaurant profile, under Service and pricing. Remember to tap Save profile.'],
      ['What is the pure vegetarian switch?', 'It tells customers your whole kitchen is vegetarian. Turn it on only if that is true.'],
      ['How do I change my phone or email?', 'Edit them under Contact on Restaurant profile and tap Save profile.'],
    ],
  ],
  [
    'Payouts',
    [
      ['When do I get paid?', 'Payouts are weekly. The next date is shown at the top of the Payouts page.'],
      ['What is deducted from each order?', 'SwadConnect commission, then GST on that commission. Payouts shows the exact amounts for each order.'],
      ['Why is an order missing from Payouts?', 'Only delivered orders are included. Orders still in progress, rejected or cancelled do not appear.'],
      ['Who sets my commission?', 'SwadConnect operations. You cannot change it in the app.'],
    ],
  ],
  [
    'Offers, ads and reviews',
    [
      ['How do offers work?', 'You choose a discount and a minimum order. You fund the discount, and commission still applies on the full order value.'],
      ['How do I pause an offer or ad?', 'Use the switch on its card on the Offers or Ads page.'],
      ['What does an ad do?', 'It promotes one dish at a daily budget that you choose. You can pause it at any time.'],
      ['When do reviews appear?', 'After a customer rates a delivered order.'],
      ['Can I reply to a review?', 'Yes. Tap Reply under the review.'],
      ['What if a review is abusive or unfair?', 'Use Contact support and mention the order number. Reviews cannot be deleted from the app.'],
    ],
  ],
  [
    'Account and app',
    [
      ['How do I sign out?', 'Tap Signed in for your restaurant name at the top right, then Sign out.'],
      ['How do I switch between light and dark?', 'Use the sun or moon button at the top right.'],
      ['What can staff members do?', 'Staff are saved with a role of Manager, Kitchen or Cashier. Role limits are not enforced yet in this version.'],
      ['Is my data saved?', 'Yes, in this browser on this device. Clearing your browser data will remove it.'],
      ['How do I contact support?', 'Tap Contact support at the top of this page. Your ticket then appears under Your tickets.'],
    ],
  ],
];
