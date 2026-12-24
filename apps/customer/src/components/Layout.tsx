import { CONNECTED, connected } from '../services/connected';
import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { useApplyTheme } from '@swad/ui';
import { useCustomer } from '../store/useCustomerStore';
import { Header } from './Header';
import { CartBar } from './CartBar';
import { MobileNav } from './MobileNav';
import { cartCount } from '../store/selectors';
import { Icon } from './Icon';
import { Img } from './Bits';
import { img } from '../data/images';

export default function Layout() {
  const s = useCustomer();
  const { pathname, hash, search } = useLocation();
  useApplyTheme(s.theme);
  useEffect(() => {
    if (hash) {
      let id: string;
      try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
      const timer = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 50);
      return () => window.clearTimeout(timer);
    }
    else window.scrollTo(0, 0);
  }, [pathname, hash, search]);

  if (s.signedOut) return <main className="customer-welcome"><section className="welcome-auth-card"><div className="auth-photo"><Img src={img('thali',800)} alt="Indian meal" priority/></div><div className="auth-content"><div className="logo"><span className="brand-symbol"><Icon name="flame" filled/></span><span>Swad<b>Connect</b></span></div><h1>Welcome back</h1><p className="m">Find meals you love and order from restaurants near you.</p><button className="btn lg" onClick={s.signIn}>Continue as {s.name}</button><p className="m auth-note">Demo account · no authentication service connected</p></div></section></main>;

  const populatedCheckout = pathname==='/checkout'&&cartCount(s)>0;
  const hasCart = cartCount(s) > 0 && (pathname==='/'||pathname==='/search'||pathname.startsWith('/r/'));
  return (
    <div className={`customer-shell${hasCart ? ' has-cart' : populatedCheckout ? ' checkout-focus' : ''}`}>
      <a className="skip-link" href="#customer-main">Skip to content</a>
      <Header />
      <div className="wrap">
        <main id="customer-main" tabIndex={-1}>
          <Outlet />
        </main>
        <footer className="footer">
          <b style={{ color: 'var(--ink)' }}>SwadConnect</b>
          <Link to="/help">Help & support</Link>
          <Link to="/account">Account</Link>
          <Link to="/orders">Orders</Link>
          <Link to="/account#addresses">Saved addresses</Link>
          <span className="footer-note">{CONNECTED?"Shared catalogue · restaurant photos and labelled illustrations":"Demo catalogue · illustrative food photos"}</span>
        </footer>
      </div>
      {hasCart && <CartBar />}
      <MobileNav />
    </div>
  );
}
