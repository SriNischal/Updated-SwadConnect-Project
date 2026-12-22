export type Theme = 'light' | 'dark';

/** Customer order lifecycle shared by the admin console and the partner app. */
export type OrderStatus = 'placed' | 'accepted' | 'ready' | 'picked' | 'delivered' | 'rejected' | 'cancelled';

export const LIVE_ORDER_STATUSES: OrderStatus[] = ['placed', 'accepted', 'ready', 'picked'];
export const CLOSED_ORDER_STATUSES: OrderStatus[] = ['delivered', 'rejected', 'cancelled'];

/** [group title, [question, answer][]] */
export type FaqGroup = [string, [string, string][]];
