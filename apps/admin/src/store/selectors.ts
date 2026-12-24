import type { OrderStatus } from '@swad/shared';
import type { Tone } from '@swad/ui';
import type { AdminData } from '../types';

export const ORDER_LABEL: Record<OrderStatus, string> = {
  placed: 'New',
  accepted: 'Accepted',
  ready: 'Ready',
  picked: 'On the way',
  delivered: 'Delivered',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
};

export const statusTone = (s: string): Tone =>
  ['delivered', 'approved', 'verified', 'resolved'].includes(s) ? 'ok' : ['rejected', 'cancelled', 'suspended'].includes(s) ? 'bad' : 'warn';

export const pendingCounts = (s: AdminData) => s.pendingCounts??({
  restaurants: s.rests.filter((r) => r.status === 'pending').length,
  riders: s.riders.filter((r) => r.kyc === 'pending').length,
  tickets: s.tickets.filter((t) => t.st === 'open').length,
  unassigned: s.orders.filter((o) => !o.rider && (o.st === 'accepted' || o.st === 'ready')).length,
});

export const restaurantName = (s: AdminData, id: number) => s.rests.find((r) => r.id === id)?.n ?? '—';
export const riderName = (s: AdminData, id: number | null) => (id ? s.riders.find((r) => r.id === id)?.n ?? '—' : null);
