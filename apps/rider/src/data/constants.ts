import type { FaqGroup } from '@swad/shared';
import type { DeliveryStatus, DocKey, RiderData } from '../types';

export const RESTAURANTS: [string, string][] = [
  ['Bezawada Biryani House', 'Benz Circle'],
  ['Tiffin Tales', 'Labbipet'],
  ['Spice', 'Suryaraopeta'],
  ['Wok Street', 'Governorpet'],
];
export const CUSTOMERS = ['Ananya R.', 'Kiran P.', 'Meghana S.', 'Rahul V.'];
/** [area, demand level 1-3] — sample data */
export const ZONES: [string, number][] = [
  ['Benz Circle', 3],
  ['Labbipet', 2],
  ['Governorpet', 2],
  ['MG Road', 3],
  ['Patamata', 1],
  ['Auto Nagar', 1],
];

export const DOC_NAMES: Record<DocKey, string> = {
  aadhaar: 'Aadhaar card',
  licence: 'Driving licence',
  rc: 'Vehicle RC',
  bank: 'Bank account proof',
  photo: 'Profile photo',
};

export const STATUS_LABEL: Record<DeliveryStatus, string> = {
  req: 'New request',
  toRest: 'Go to restaurant',
  atRest: 'At restaurant',
  picked: 'Picked up',
  atCust: 'At customer',
  done: 'Delivered',
  rejected: 'Rejected',
};

export const FLOW: DeliveryStatus[] = ['toRest', 'atRest', 'picked', 'atCust', 'done'];
export const ACTIVE: DeliveryStatus[] = ['toRest', 'atRest', 'picked', 'atCust'];

export const DEFAULT_DATA: RiderData = {
  theme: typeof window !== 'undefined' && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light',
  signedOut: false,
  online: false,
  since: 0,
  mins: 0,
  shift: 'full',
  nid: 5001,
  orders: [],
  cash: 0,
  rej: 0,
  p: { name: 'Ravi Kumar', phone: '', vehicle: 'Bike', plate: '', city: 'Vijayawada', bank: '', ifsc: '', emg: '', emgp: '' },
  docs: { aadhaar: 0, licence: 0, rc: 0, bank: 0, photo: 0 },
  tickets: [],
};

export const FAQ: FaqGroup[] = [
  [
    'Getting started',
    [
      ['How do I start getting orders?', 'Upload and verify your documents, then tap Go online on Home. Choose full-time or part-time to match your schedule.'],
      ['How long does document verification take?', 'The app cannot show an exact time. If you have waited a while, raise a ticket and choose Documents.'],
      ['Which documents do I need?', 'Aadhaar card, driving licence, vehicle RC, bank account proof and a clear profile photo.'],
      ['Can I work part-time?', 'Yes. Switch between Full-time and Part-time on Home.'],
    ],
  ],
  [
    'Deliveries',
    [
      ['Can I see my pay before accepting?', 'Yes. Each request shows the total and its breakdown before you accept.'],
      ['What are the delivery steps?', 'Accept, go to the restaurant, reached restaurant, picked up, reached customer, then confirm with the customer code.'],
      ['What is the customer code?', 'A 4 digit code the customer shares at the door. Enter it to confirm the handover.'],
      ['What if the customer is not answering?', 'Wait at the address, try calling, then raise a ticket with the order number from Help.'],
      ['What if the food looks wrong at pickup?', 'Do not accept it. Raise a ticket with the order number so support can help.'],
      ['Can I reject a request?', 'Yes, but daily bonuses apply only if you reject no more than 1 order. Your rejections are shown on Incentives.'],
      ['How do I navigate?', 'Tap Navigate on a delivery to open directions in your maps app.'],
    ],
  ],
  [
    'Earnings and cash',
    [
      ['How is my pay calculated?', 'Base pay, distance after the first 2 km, a peak hour bonus and any tip. Earnings shows the rate card and the breakdown for every delivery.'],
      ['When do I get paid?', 'Earnings are paid weekly to your bank account. The next date is on Earnings.'],
      ['What is cash in hand?', 'Cash you collected from customers on cash-on-delivery orders. Deposit it on Earnings.'],
      ['What if a delivery is missing from Earnings?', 'Only completed deliveries appear. Raise a ticket with the order number if one is missing.'],
      ['How do incentives work?', 'Complete the number of deliveries shown on Incentives in a day to unlock each bonus.'],
    ],
  ],
  [
    'Safety and account',
    [
      ['What should I do in an emergency?', 'Call 112 right away, then tell support through Help once you are safe.'],
      ['How do I report an accident?', 'Call 112 if anyone is hurt, then raise a ticket with the topic Safety.'],
      ['How do I change my bank account?', 'Edit it on Profile and tap Save profile.'],
      ['How do I sign out?', 'Tap your name at the top right, then Sign out.'],
      ['Is my data saved?', 'Yes, in this browser on this device. Clearing browser data will remove it.'],
    ],
  ],
];
