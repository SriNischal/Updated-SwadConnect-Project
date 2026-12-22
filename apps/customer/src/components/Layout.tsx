import { useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { SignedOut, useApplyTheme } from '@swad/ui';
import { useCustomer } from '../store/useCustomerStore';
import { Header } from './Header';
import { CartBar } from './CartBar';
import { MobileNav } from './MobileNav';
import { cartCount } from '../store/selectors';

export default function Layout() {
  const s = useCustomer();
  const { pathname, hash } = useLocation();
  useApplyTheme(s.theme);
  useEffect(() => {
    if (hash) {
      let id: string;
      try { id = decodeURIComponent(hash.slice(1)); } catch { return; }
      const timer = window.setTimeout(() => document.getElementById(id)?.scrollIntoView({ block: 'start' }), 50);
      return () => window.clearTimeout(timer);
    }
    else window.scrollTo(0, 0);
  }, [pathname, hash]);

  if (s.signedOut) return <SignedOut label={`Continue as ${s.name}`} onSignIn={s.signIn} />;

  const hasCart = cartCount(s) > 0 && pathname !== '/checkout' && !pathname.startsWith('/orders/');
  return (
    <div className={`customer-shell${hasCart ? ' has-cart' : ''}`}>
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
          <span className="footer-note">Demo · sample data</span>
        </footer>
      </div>
      {hasCart && <CartBar />}
      <MobileNav />
    </div>
  );
}
