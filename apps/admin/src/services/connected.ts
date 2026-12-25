import { ConnectedClient } from '@swad/shared';
export const connected = new ConnectedClient('admin',import.meta.env.VITE_USE_MOCKS !== 'true',import.meta.env.VITE_API_URL ?? '/api/v1');
export const CONNECTED = connected.enabled;

// Operations dashboard uses its own period-scoped endpoint, not the legacy all-history snapshot.
connected.setViewContext(()=>({ops_dashboard:'true'}));
