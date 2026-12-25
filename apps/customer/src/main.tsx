import { installNativeMobile } from '@swad/shared';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider, DisplaySettingsProvider, ConnectedGate } from '@swad/ui';
import '@swad/ui/theme.css';
import './index.css';
import './premium.css';
import App from './App';
import { connected } from './services/connected';
import { applyConnectedState, resetConnectedState } from './store/useCustomerStore';

installNativeMobile();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <DisplaySettingsProvider>
        <ToastProvider>
          <ConnectedGate client={connected} apply={applyConnectedState} reset={resetConnectedState}><App /></ConnectedGate>
        </ToastProvider>
      </DisplaySettingsProvider>
    </BrowserRouter>
  </StrictMode>,
);
