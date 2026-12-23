/** Legacy prototype REST contract kept for reference. Connected mode uses services/connected.ts and the authenticated role-state / named-action API. Do not call unimplemented legacy paths. */
import type { OrderStatus } from '@swad/shared';
import { api } from './api';
import type { AdCampaign, Dish, Offer, PartnerOrder, RestaurantProfile, Review, StaffMember, Ticket } from '../types';

export const partnerService = {
  // Store status
  getStore: () => api.get<{ approved: boolean; accepting: boolean; auto_accept: boolean; commission: number }>('/partner/store'),
  setAccepting: (accepting: boolean, reopen?: string) => api.patch('/partner/store', { accepting, reopen }),
  setAutoAccept: (auto_accept: boolean) => api.patch('/partner/store', { auto_accept }),

  // Orders
  listOrders: (params = '') => api.get<PartnerOrder[]>(`/partner/orders${params}`),
  acceptOrder: (id: number, prep_minutes: number) => api.post<PartnerOrder>(`/partner/orders/${id}/accept`, { prep_minutes }),
  rejectOrder: (id: number, reason: string) => api.post<PartnerOrder>(`/partner/orders/${id}/reject`, { reason }),
  setOrderStatus: (id: number, status: OrderStatus) => api.post<PartnerOrder>(`/partner/orders/${id}/status`, { status }),

  // Menu
  listSections: () => api.get<string[]>('/partner/menu/sections'),
  addSection: (name: string) => api.post('/partner/menu/sections', { name }),
  removeSection: (name: string) => api.del(`/partner/menu/sections/${encodeURIComponent(name)}`),
  listDishes: () => api.get<Dish[]>('/partner/menu/dishes'),
  createDish: (d: Omit<Dish, 'id'>) => api.post<Dish>('/partner/menu/dishes', d),
  updateDish: (d: Dish) => api.put<Dish>(`/partner/menu/dishes/${d.id}`, d),
  deleteDish: (id: number) => api.del(`/partner/menu/dishes/${id}`),
  setStock: (id: number, in_stock: boolean, until?: string) => api.patch(`/partner/menu/dishes/${id}/stock`, { in_stock, until }),
  importMenu: (file: File) => {
    const body = new FormData();
    body.append('file', file);
    return api.post<{ imported: number }>('/partner/menu/import', body);
  },

  // Reviews, insights, payouts
  listReviews: () => api.get<Review[]>('/partner/reviews'),
  replyReview: (orderId: number, reply: string) => api.post(`/partner/reviews/${orderId}/reply`, { reply }),
  insights: () => api.get('/partner/insights'),
  payouts: () => api.get('/partner/payouts'),

  // Growth
  listOffers: () => api.get<Offer[]>('/partner/offers'),
  createOffer: (o: Omit<Offer, 'id'>) => api.post<Offer>('/partner/offers', o),
  updateOffer: (o: Offer) => api.put<Offer>(`/partner/offers/${o.id}`, o),
  deleteOffer: (id: number) => api.del(`/partner/offers/${id}`),
  listAds: () => api.get<AdCampaign[]>('/partner/ads'),
  createAd: (a: Omit<AdCampaign, 'id'>) => api.post<AdCampaign>('/partner/ads', a),
  updateAd: (a: AdCampaign) => api.put<AdCampaign>(`/partner/ads/${a.id}`, a),
  deleteAd: (id: number) => api.del(`/partner/ads/${id}`),

  // Team, support, profile
  listStaff: () => api.get<StaffMember[]>('/partner/staff'),
  addStaff: (m: Omit<StaffMember, 'id'>) => api.post<StaffMember>('/partner/staff', m),
  removeStaff: (id: number) => api.del(`/partner/staff/${id}`),
  createTicket: (subject: string, message: string) => api.post<Ticket>('/partner/tickets', { subject, message }),
  getProfile: () => api.get<RestaurantProfile>('/partner/profile'),
  saveProfile: (p: RestaurantProfile) => api.put<RestaurantProfile>('/partner/profile', p),
  setDayOff: (date: string) => api.put('/partner/day-off', { date }),
};
