import { ConnectedClient } from '@swad/shared';
export const connected = new ConnectedClient('customer',import.meta.env.VITE_USE_MOCKS !== 'true',import.meta.env.VITE_API_URL ?? '/api/v1');
export const CONNECTED = connected.enabled;
