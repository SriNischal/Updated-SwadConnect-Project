import { Navigate, Route, Routes } from 'react-router-dom';
import BusinessTools from './pages/BusinessTools';
import Layout from './components/Layout';
import Overview from './pages/Overview';
import Orders from './pages/Orders';
import Reviews from './pages/Reviews';
import Menu from './pages/Menu';
import Insights from './pages/Insights';
import Payouts from './pages/Payouts';
import Offers from './pages/Offers';
import Ads from './pages/Ads';
import Staff from './pages/Staff';
import Help from './pages/Help';
import Profile from './pages/Profile';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Overview />} />
        <Route path="orders" element={<Orders />} />
        <Route path="reviews" element={<Reviews />} />
        <Route path="menu" element={<Menu />} />
        <Route path="insights" element={<Insights />} />
        <Route path="payouts" element={<Payouts />} />
        <Route path="offers" element={<Offers />} />
        <Route path="ads" element={<Ads />} />
        <Route path="staff" element={<Staff />} />
        <Route path="help" element={<Help />} />
        <Route path="profile" element={<Profile />} />
        <Route path="tools" element={<BusinessTools />} />
        <Route path="tools/:module" element={<BusinessTools />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
