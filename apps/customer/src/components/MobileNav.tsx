import { useRef } from 'react';
import { useMeasuredHeight } from '@swad/ui';
import { NavLink, useLocation } from 'react-router-dom';
import { Icon } from './Icon';
import { useT } from '../lib/i18n';

export function MobileNav() {
  const t = useT();
  const barRef = useRef<HTMLElement>(null);
  useMeasuredHeight(barRef, '--nav-space');
  const { pathname } = useLocation();
  return (
    <nav ref={barRef} className="customer-mobile-nav bottom-nav" aria-label="Main navigation">
      <NavLink to="/" end className={pathname.startsWith('/r/') ? 'active' : undefined}><Icon name="home" /><span>{t('home')}</span></NavLink>
      <NavLink to="/search"><Icon name="search" /><span>{t('search')}</span></NavLink>
      <NavLink to="/orders"><Icon name="bag" /><span>{t('orders')}</span></NavLink>
      <NavLink to="/account"><Icon name="user" /><span>{t('account')}</span></NavLink>
    </nav>
  );
}
