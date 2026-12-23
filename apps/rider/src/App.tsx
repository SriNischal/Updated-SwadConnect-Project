import { Navigate, Route, Routes } from 'react-router-dom';
import RiderTools from './pages/RiderTools';
import Layout from './components/Layout';
import Home from './pages/Home';
import Deliveries from './pages/Deliveries';
import Earnings from './pages/Earnings';
import Incentives from './pages/Incentives';
import Profile from './pages/Profile';
import Help from './pages/Help';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="deliveries" element={<Deliveries />} />
        <Route path="earnings" element={<Earnings />} />
        <Route path="incentives" element={<Incentives />} />
        <Route path="profile" element={<Profile />} />
        <Route path="help" element={<Help />} />
        <Route path="tools" element={<RiderTools />} />
        <Route path="tools/:module" element={<RiderTools />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}
