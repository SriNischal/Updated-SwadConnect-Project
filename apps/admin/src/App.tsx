import { Navigate, Route, Routes } from 'react-router-dom';
import PlatformTools from './pages/PlatformTools';
import Layout from './components/Layout';
import Dashboard from './pages/Dashboard';
import Orders from './pages/Orders';
import Restaurants from './pages/Restaurants';
import Riders from './pages/Riders';
import Customers from './pages/Customers';
import Payouts from './pages/Payouts';
import Support from './pages/Support';
import Settings from './pages/Settings';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Dashboard />} />
        <Route path="orders" element={<Orders />} />
        <Route path="restaurants" element={<Restaurants />} />
        <Route path="riders" element={<Riders />} />
        <Route path="customers" element={<Customers />} />
        <Route path="payouts" element={<Payouts />} />
        <Route path="support" element={<Support />} />
        <Route path="settings" element={<Settings />} />
        <Route path="tools" element={<PlatformTools />} />
        <Route path="tools/:module" element={<PlatformTools />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
