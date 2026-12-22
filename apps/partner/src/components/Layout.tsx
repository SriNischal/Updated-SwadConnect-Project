import { useEffect } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { SignedOut, TopBar, useApplyTheme } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';

export default function Layout() {
  const s = usePartner();
  const { pathname } = useLocation();
  useApplyTheme(s.theme);
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  if (s.signedOut) return <SignedOut label={`Sign in as ${s.p.name}`} onSignIn={s.signIn} />;

  return (
    <div className="wrap operations-wrap">
      <TopBar
        pill="PARTNER"
        items={[
          { to: '/', label: 'Overview', mobileLabel: 'Home' },
          { to: '/orders', label: 'Orders' },
          { to: '/reviews', label: 'Reviews' },
          { to: '/menu', label: 'Menu' },
          { to: '/insights', label: 'Insights' },
          { to: '/payouts', label: 'Payouts' },
          { to: '/offers', label: 'Offers' },
          { to: '/ads', label: 'Ads' },
          { to: '/staff', label: 'Staff' },
          { to: '/help', label: 'Help' },
          { to: '/profile', label: 'Restaurant profile' },
        ]}
        accountCaption="Signed in for"
        accountName={s.p.name}
        theme={s.theme}
        onToggleTheme={s.toggleTheme}
        onSignOut={s.signOut}
      />
      {!s.approved && pathname !== '/' && <div className="banner">Awaiting SwadConnect approval. Orders start once approved.</div>}
      <main>
        <Outlet />
      </main>
    </div>
  );
}
