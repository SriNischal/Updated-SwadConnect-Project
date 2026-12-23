/** Legacy prototype REST contract kept for reference. Connected mode uses services/connected.ts and the authenticated role-state / named-action API. Do not call unimplemented legacy paths. */
import { api } from './api';
import type { Address, CartLine, CustomerOrder, Restaurant } from '../types';

export const customerService = {
  requestOtp: (phone: string) => api.post('/auth/otp/request', { phone, role: 'customer' }),
  verifyOtp: (phone: string, code: string) => api.post<{ access_token: string }>('/auth/otp/verify', { phone, code }),

  home: (city: string) => api.get(`/customer/home?city=${encodeURIComponent(city)}`), // hero stats, cravings, promos, rails
  listRestaurants: (city: string, filters = '') => api.get<Restaurant[]>(`/customer/restaurants?city=${encodeURIComponent(city)}${filters}`),
  getRestaurant: (id: string) => api.get<Restaurant>(`/customer/restaurants/${id}`),
  search: (q: string, city: string) => api.get(`/customer/search?q=${encodeURIComponent(q)}&city=${encodeURIComponent(city)}`),

  quote: (restaurantId: string, lines: CartLine[], coupon: string | null, tip: number, donate: boolean) =>
    api.post('/customer/cart/quote', { restaurant_id: restaurantId, lines, coupon, tip, donate }), // server-side bill
  listCoupons: (restaurantId: string) => api.get(`/customer/coupons?restaurant_id=${restaurantId}`),
  placeOrder: (body: unknown) => api.post<CustomerOrder>('/customer/orders', body),
  listOrders: () => api.get<CustomerOrder[]>('/customer/orders'),
  getOrder: (id: number) => api.get<CustomerOrder>(`/customer/orders/${id}`), // poll or use SSE/WebSocket for live tracking
  cancelOrder: (id: number) => api.post(`/customer/orders/${id}/cancel`),
  rateOrder: (id: number, food: number, rider: number, text: string) => api.post(`/customer/orders/${id}/rating`, { food, rider, text }),

  listAddresses: () => api.get<Address[]>('/customer/addresses'),
  addAddress: (a: Omit<Address, 'id'>) => api.post<Address>('/customer/addresses', a),
  removeAddress: (id: string) => api.del(`/customer/addresses/${id}`),
  toggleFavourite: (restaurantId: string) => api.post(`/customer/favourites/${restaurantId}`),
  wallet: () => api.get('/customer/wallet'),
  joinMembership: () => api.post('/customer/membership'),
  notifications: () => api.get('/customer/notifications'),
  createTicket: (orderId: number | null, topic: string, message: string) => api.post('/customer/tickets', { order_id: orderId, topic, message }),
};
