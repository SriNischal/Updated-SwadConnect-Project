/** Legacy prototype REST contract kept for reference. Connected mode uses services/connected.ts and the authenticated role-state / named-action API. Do not call unimplemented legacy paths. */
import { api } from './api';
import type { Delivery, DeliveryStatus, DocKey, RiderProfile, Ticket } from '../types';

export const riderService = {
  requestOtp: (phone: string) => api.post('/auth/otp/request', { phone, role: 'rider' }),
  verifyOtp: (phone: string, code: string) => api.post<{ access_token: string }>('/auth/otp/verify', { phone, code }),

  setOnline: (online: boolean, shift: 'full' | 'part') => api.post('/rider/status', { online, shift }),
  listRequests: () => api.get<Delivery[]>('/rider/requests'),
  accept: (id: number) => api.post<Delivery>(`/rider/deliveries/${id}/accept`),
  reject: (id: number) => api.post(`/rider/deliveries/${id}/reject`),
  step: (id: number, status: DeliveryStatus) => api.post<Delivery>(`/rider/deliveries/${id}/status`, { status }),
  confirmDelivery: (id: number, code: string) => api.post<Delivery>(`/rider/deliveries/${id}/deliver`, { code }),
  history: () => api.get<Delivery[]>('/rider/deliveries'),

  earnings: () => api.get('/rider/earnings'),
  incentives: () => api.get('/rider/incentives'),
  depositCash: (amount: number) => api.post('/rider/cash/deposit', { amount }),

  getProfile: () => api.get<RiderProfile>('/rider/profile'),
  saveProfile: (p: RiderProfile) => api.put<RiderProfile>('/rider/profile', p),
  uploadDocument: (kind: DocKey, file: File) => {
    const body = new FormData();
    body.append('file', file);
    return api.post(`/rider/documents/${kind}`, body);
  },

  createTicket: (subject: string, message: string) => api.post<Ticket>('/rider/tickets', { subject, message }),
};
