import { useRef } from 'react';
import { useMeasuredHeight } from '@swad/ui';
import { Link } from 'react-router-dom';
import { inr } from '@swad/shared';
import { restaurantById } from '../data/catalog';
import { useCustomer } from '../store/useCustomerStore';
import { cartCount, itemTotal } from '../store/selectors';
import { Icon } from './Icon';

export function CartBar() {
  const s = useCustomer();
  const n = cartCount(s);
  const barRef = useRef<HTMLAnchorElement>(null);
  useMeasuredHeight(barRef, '--cart-space');
  if (!n) return null;
  const r = restaurantById(s.cart.restaurantId!);
  return (
    <Link ref={barRef} className="cartbar" to="/checkout">
      <span>
        {n} item{n > 1 ? 's' : ''} · {inr(itemTotal(s))}
        <div className="cart-source" style={{ fontWeight: 500, fontSize: '0.8125rem', opacity: 0.85 }}>from {r?.name}</div>
      </span>
      <span className="cart-action">
        View cart <Icon name="arrowR" />
      </span>
    </Link>
  );
}
