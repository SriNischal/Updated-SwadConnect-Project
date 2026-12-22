import { createApiClient } from '@swad/shared';

export const USE_MOCKS = import.meta.env.VITE_USE_MOCKS !== 'false';

export const api = createApiClient({
  baseUrl: import.meta.env.VITE_API_URL ?? '/api/v1',
  getToken: () => localStorage.getItem('swad_customer_token'),
  onUnauthorized: () => localStorage.removeItem('swad_customer_token'),
});
