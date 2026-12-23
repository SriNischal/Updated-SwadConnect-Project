import { useRef } from 'react';
import { useMeasuredHeight } from '@swad/ui';
import { NavLink, useLocation } from 'react-router-dom';
import { Icon } from './Icon';
import { useT } from '../lib/i18n';
import { useCustomer } from '../store/useCustomerStore';
import { cartCount } from '../store/selectors';

export function MobileNav() {
  const t = useT();
  const count = useCustomer(cartCount);
  const barRef = useRef<HTMLElement>(null);
  useMeasuredHeight(barRef, '--nav-space');
  const { pathname } = useLocation();
  return (
    <nav ref={barRef} className="customer-mobile-nav bottom-nav" aria-label="Main navigation">
      <NavLink to="/" end className={(pathname.startsWith('/r/') || pathname==='/search') ? 'active' : undefined}><Icon name="home" /><span>{t('home')}</span></NavLink>
      <NavLink to="/orders"><Icon name="clock" /><span>{t('orders')}</span></NavLink>
      <NavLink to="/checkout" aria-label={t('cart')+", "+count+" items"}><span className="nav-cart-icon"><Icon name="bag"/>{count>0&&<span className="nav-cart-count" aria-hidden="true">{count}</span>}</span><span>{t('cart')}</span></NavLink>
      <NavLink to="/account"><Icon name="user" /><span>{t('account')}</span></NavLink>
    </nav>
  );
}
