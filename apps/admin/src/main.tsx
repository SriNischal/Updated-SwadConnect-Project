import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ToastProvider, DisplaySettingsProvider } from '@swad/ui';
import '@swad/ui/theme.css';
import './index.css';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <DisplaySettingsProvider>
        <ToastProvider>
          <App />
        </ToastProvider>
      </DisplaySettingsProvider>
    </BrowserRouter>
  </StrictMode>,
);
