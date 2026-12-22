import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ago } from '@swad/shared';
import { DisplaySettings, useMeasuredHeight } from '@swad/ui';
import { useCustomer } from '../store/useCustomerStore';
import { cartCount, isLive } from '../store/selectors';
import { LANGS, useT } from '../lib/i18n';
import { Icon } from './Icon';
import { LocationModal } from './LocationModal';

function Menu({ button, children, label }: { button: (open: boolean, toggle: () => void) => ReactNode; children: (close: () => void) => ReactNode; label: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const c = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const k = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('click', c);
    document.addEventListener('keydown', k);
    return () => {
      document.removeEventListener('click', c);
      document.removeEventListener('keydown', k);
    };
  }, [open]);
  return (
    <div className="rel" ref={ref}>
      {button(open, () => setOpen((o) => !o))}
      {open && (
        <div className="dropdown" role="menu" aria-label={label}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}

export function Header() {
  const s = useCustomer();
  const t = useT();
  const nav = useNavigate();
  const [loc, setLoc] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const headerRef = useRef<HTMLElement>(null);
  useMeasuredHeight(headerRef, '--header-space');
  const count = cartCount(s);
  const unread = s.notifications.filter((n) => !n.read).length;
  const live = s.orders.find((o) => isLive(o));
  const selected=s.addresses.find(a=>a.id===s.addressId);
  const destination=s.deliveryLocation.area||s.city;

  return (
    <header className="hdr" ref={headerRef}>
      <Link to="/" className="logo" aria-label="SwadConnect home">
        {/* <i>
          <Icon name="flame" size={22} />
        </i> */}
        <span>
          Swad<b>Connect</b>
        </span>
      </Link>
      <div className="header-location-row">
        <button className="pillbtn delivery-location" onClick={()=>setLoc(true)} aria-label={`Delivering to ${destination}, ${s.city}. ${t('changeArea')}`}>
          <Icon name={selected?(selected.label==='Home'?'home':selected.label==='Work'?'briefcase':'bookmark'):'pin'} style={{color:'var(--acc)'}}/>
          <span className="destination-copy">
            {destination}
            <small>{selected?`${selected.label} · ${s.city}`:s.deliveryLocation.area?s.city:t('changeArea')}</small>
          </span>
          <Icon name="chevron" size={16}/>
        </button>
        <div className="location-shortcuts">
          <Link className="pillbtn location-shortcut" to="/account#addresses" aria-label="Saved addresses" title="Saved addresses"><Icon name="bookmark"/></Link>
          <Link className="pillbtn location-shortcut" to="/account#favourites" aria-label="Favourites" title="Favourites"><Icon name="heart" filled={s.favourites.length+s.favouriteDishes.length>0} style={{color:s.favourites.length+s.favouriteDishes.length>0?'var(--acct)':undefined}}/></Link>
        </div>
      </div>
      <div className="sp" />
      <div className="header-actions">
      <Link className="pillbtn hide-sm" to="/orders">
        {live && <span className="dot" aria-label="Live order" />}
        {t('orders')}
      </Link>
      <Menu
        label="Language"
        button={(open, toggle) => (
          <button className="pillbtn language-control" aria-label="Language" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
            <Icon name="globe" />
            <span className="language-text">{LANGS.find(([k]) => k === s.lang)?.[1]}</span>
          </button>
        )}
      >
        {(close) =>
          LANGS.map(([k, l]) => (
            <button key={k} className="item" role="menuitemradio" aria-checked={s.lang === k} onClick={() => (s.setLang(k), close())}>
              {l} {s.lang === k && <Icon name="check" style={{ marginLeft: 'auto', color: 'var(--ok)' }} />}
            </button>
          ))
        }
      </Menu>
      <Menu
        label="Notifications"
        button={(open, toggle) => (
          <button
            className="pillbtn"
            aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
            aria-haspopup="menu"
            aria-expanded={open}
            onClick={() => {
              toggle();
              if (!open) window.setTimeout(s.markNotificationsRead, 1500);
            }}
          >
            {unread > 0 && <span className="dot" />}
            <Icon name="bell" />
          </button>
        )}
      >
        {() => (
          <div className="notifications-content">
            <b style={{ display: 'block', padding: '0.375rem 0.5rem 0.625rem' }}>Notifications</b>
            {s.notifications.map((n) => (
              <div key={n.id} style={{ padding: '0.625rem 0.5rem', borderTop: '1px solid var(--line)', opacity: n.read ? 0.7 : 1 }}>
                <b>{n.title}</b>
                <div className="m">{n.body}</div>
                <div className="m" style={{ fontSize: '0.75rem' }}>
                  {ago(n.at)}
                </div>
              </div>
            ))}
          </div>
        )}
      </Menu>
      <Link className="pillbtn" to="/checkout" aria-label={`${t('cart')}, ${count} items`}>
        <Icon name="bag" />
        <span className="hide-sm">{t('cart')}</span>
        {count > 0 && <span className="count">{count}</span>}
      </Link>
      <Menu
        label="Account"
        button={(open, toggle) => (
          <button className="avatar" aria-label="Account menu" aria-haspopup="menu" aria-expanded={open} onClick={toggle}>
            {s.name.charAt(0).toUpperCase()}
          </button>
        )}
      >
        {(close) => (
          <>
            <div style={{ padding: '0.5rem 0.75rem 0.75rem' }}>
              <b>{s.name}</b>
              <div className="m">{s.member ? 'Swad One member' : 'Free account'}</div>
            </div>
            <Link to="/account" onClick={close}>
              <Icon name="user" /> {t('account')}
            </Link>
            <Link to="/orders" onClick={close}>
              <Icon name="bag" /> {t('orders')}
            </Link>
            <Link to="/account#addresses" onClick={close}>
              <Icon name="bookmark" /> Saved addresses
            </Link>
            <Link to="/account#favourites" onClick={close}>
              <Icon name="heart" /> Favourites
            </Link>
            <Link to="/account#one" onClick={close}>
              <Icon name="crown" /> Swad One
            </Link>
            <button className="item" onClick={s.toggleVegMode} role="menuitemcheckbox" aria-checked={s.vegMode}>
              <Icon name="leaf" style={{ color: 'var(--veg)' }} /> {t('vegMode')}
              <span className="sw" aria-hidden="true" aria-checked={s.vegMode} style={{ marginLeft: 'auto', pointerEvents: 'none' }} role="presentation" />
            </button>
            <button className="item" onClick={s.toggleTheme}>
              <Icon name={s.theme === 'dark' ? 'sun' : 'moon'} /> {s.theme === 'dark' ? 'Light theme' : 'Dark theme'}
            </button>
            <button className="item" onClick={() => { close(); setDisplayOpen(true); }}>
              <span className="display-icon" aria-hidden="true">Aa</span> Display size
            </button>
            <Link to="/help" onClick={close}>
              <Icon name="help" /> Help & support
            </Link>
            <button
              className="item"
              style={{ color: 'var(--bad)' }}
              onClick={() => {
                close();
                s.signOut();
                nav('/');
              }}
            >
              <Icon name="logout" /> Sign out
            </button>
          </>
        )}
      </Menu>
      </div>
      {loc && <LocationModal onClose={() => setLoc(false)} />}
      {displayOpen && <DisplaySettings onClose={() => setDisplayOpen(false)} />}
    </header>
  );
}
