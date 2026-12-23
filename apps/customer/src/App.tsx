import { Navigate, Route, Routes } from 'react-router-dom';
import Services from './pages/Services';
import Layout from './components/Layout';
import Home from './pages/Home';
import RestaurantPage from './pages/Restaurant';
import Search from './pages/Search';
import Checkout from './pages/Checkout';
import Track from './pages/Track';
import Orders from './pages/Orders';
import Account from './pages/Account';
import Help from './pages/Help';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="r/:id" element={<RestaurantPage />} />
        <Route path="search" element={<Search />} />
        <Route path="checkout" element={<Checkout />} />
        <Route path="orders" element={<Orders />} />
        <Route path="orders/:id" element={<Track />} />
        <Route path="account" element={<Account />} />
        <Route path="help" element={<Help />} />
        <Route path="account/services" element={<Services />} />
        <Route path="account/services/:module" element={<Services />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
