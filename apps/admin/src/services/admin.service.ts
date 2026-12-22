/**
 * API contract for the admin console. Not called yet: the store in
 * src/store/useAdminStore.ts uses demo data. Wire these in one screen at a
 * time once the matching backend endpoint returns real data.
 * Endpoints live in backend/app/api/v1/endpoints/admin.py.
 */
import { api } from './api';
import type { AdminUser, Customer, LogEntry, Order, PlatformSettings, Restaurant, Rider, Ticket } from '../types';

export const adminService = {
  dashboard: () => api.get<Record<string, number>>('/admin/dashboard'),

  listOrders: (params = '') => api.get<Order[]>(`/admin/orders${params}`),
  cancelOrder: (id: number, reason: string) => api.post<Order>(`/admin/orders/${id}/cancel`, { reason }),
  assignRider: (id: number, riderId: number) => api.post<Order>(`/admin/orders/${id}/assign`, { rider_id: riderId }),

  listRestaurants: (status?: string) => api.get<Restaurant[]>(`/admin/restaurants${status ? `?status=${status}` : ''}`),
  setRestaurantStatus: (id: number, status: Restaurant['status']) => api.patch<Restaurant>(`/admin/restaurants/${id}`, { status }),
  setCommission: (id: number, commission: number) => api.patch<Restaurant>(`/admin/restaurants/${id}`, { commission }),

  listRiders: (kyc?: string) => api.get<Rider[]>(`/admin/riders${kyc ? `?kyc=${kyc}` : ''}`),
  setRiderKyc: (id: number, kyc: Rider['kyc']) => api.patch<Rider>(`/admin/riders/${id}`, { kyc }),
  collectCash: (id: number) => api.post<Rider>(`/admin/riders/${id}/collect-cash`),

  listCustomers: () => api.get<Customer[]>('/admin/customers'),
  setCustomerBlocked: (id: number, blocked: boolean) => api.patch<Customer>(`/admin/customers/${id}`, { blocked }),

  listPayouts: () => api.get<unknown[]>('/admin/payouts'),
  markPayoutPaid: (payeeKey: string) => api.post(`/admin/payouts/${payeeKey}/mark-paid`),

  listTickets: (status?: string) => api.get<Ticket[]>(`/admin/tickets${status ? `?status=${status}` : ''}`),
  replyTicket: (id: number, message: string) => api.post<Ticket>(`/admin/tickets/${id}/reply`, { message }),
  resolveTicket: (id: number) => api.post<Ticket>(`/admin/tickets/${id}/resolve`),

  getSettings: () => api.get<PlatformSettings>('/admin/settings'),
  saveSettings: (s: PlatformSettings) => api.put<PlatformSettings>('/admin/settings', s),

  listAdmins: () => api.get<AdminUser[]>('/admin/team'),
  addAdmin: (name: string, role: string) => api.post<AdminUser>('/admin/team', { name, role }),
  removeAdmin: (id: number) => api.del(`/admin/team/${id}`),

  auditLog: () => api.get<LogEntry[]>('/admin/audit-log'),
};
