import { useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ago } from '@swad/shared';
import { DisplaySettings, Modal, Switch, useMeasuredHeight } from '@swad/ui';
import { useCustomer } from '../store/useCustomerStore';
import { cartCount, isLive } from '../store/selectors';
import { LANGS, useT } from '../lib/i18n';
import { Icon } from './Icon';
import { LocationModal } from './LocationModal';
import { DiscoverySearch } from './DiscoverySearch';

type Panel = 'location' | 'language' | 'notifications' | 'account' | 'display' | null;

export function Header() {
  const s = useCustomer();
  const t = useT();
  const nav = useNavigate();
  const { pathname } = useLocation();
  const discovery = pathname === "/" || pathname === "/search";
  const [panel, setPanel] = useState<Panel>(null);
  const close = () => setPanel(null);
  const headerRef = useRef<HTMLElement>(null);
  useMeasuredHeight(headerRef, '--header-space');
  const count = cartCount(s);
  const unread = s.notifications.filter(n => !n.read).length;
  const live = s.orders.some(o => isLive(o));
  const selected = s.addresses.find(a => a.id === s.addressId);
  const destination = s.deliveryLocation.area || s.city;
  const hasFavourites = s.favourites.length + s.favouriteDishes.length > 0;

  return (
    <header className={"hdr"+(discovery?" discovery-header":"")} ref={headerRef}>
      <Link to="/" className="logo" aria-label="SwadConnect home"><span className="brand-symbol"><Icon name="flame" filled/></span><span>Swad<b>Connect</b></span></Link>
      <div className="header-location-row">
        <button className="pillbtn delivery-location" onClick={() => setPanel('location')} aria-label={`Delivering to ${destination}, ${s.city}. ${t('changeArea')}`}>
          <Icon name={selected ? (selected.label === 'Home' ? 'home' : selected.label === 'Work' ? 'briefcase' : 'bookmark') : 'pin'} style={{color:'var(--acct)'}}/>
          <span className="destination-copy"><small>{selected ? `Deliver to ${selected.label}` : 'Deliver to'}</small><strong>{destination}</strong>{destination!==s.city&&<small className="location-city"> · {s.city}</small>}</span>
          <Icon name="chevron" size={16}/>
        </button>
        <div className="location-shortcuts">
          <Link className="pillbtn location-shortcut" to="/account#addresses" aria-label="Saved addresses" title="Saved addresses"><Icon name="bookmark"/></Link>
          <Link className={`pillbtn location-shortcut${hasFavourites ? ' selected-shortcut' : ''}`} to="/account#favourites" aria-label="Favourites" title="Favourites"><Icon name="heart" filled={hasFavourites}/></Link>
        </div>
      </div>
      <nav className="desktop-nav" aria-label="Desktop navigation">
        <NavLink to="/orders">{live && <span className="nav-dot"/>}{t('orders')}</NavLink>
      </nav>
      <div className="header-actions">
        <button className="pillbtn language-control" aria-label="Language" aria-haspopup="dialog" onClick={() => setPanel('language')}><Icon name="globe"/><span className="language-text">{LANGS.find(([k]) => k === s.lang)?.[1]}</span></button>
        <button className="pillbtn icon-control desktop-notifications" aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`} aria-haspopup="dialog" onClick={() => {setPanel('notifications'); s.markNotificationsRead();}}>
          {unread > 0 && <span className="dot"/>}<Icon name="bell"/>
        </button>
        <Link className="pillbtn icon-control desktop-cart" to="/checkout" aria-label={`${t('cart')}, ${count} items`}><Icon name="bag"/>{count > 0 && <span className="count">{count}</span>}</Link>
        <button className="avatar" aria-label="Account menu" aria-haspopup="dialog" onClick={() => setPanel('account')}>{s.name.charAt(0).toUpperCase()}{unread>0&&<span className="avatar-notification" aria-hidden="true"/>}</button>
      </div>
      {discovery && <DiscoverySearch/>}
      {panel === 'location' && <LocationModal onClose={close}/>}
      {panel === 'display' && <DisplaySettings onClose={close}/>}
      {panel === 'language' && <Modal title="Language" onClose={close} closeLabel="Close">
        <div className="panel-list">{LANGS.map(([k,l]) => <button key={k} className={`opt${s.lang === k ? ' on' : ''}`} aria-pressed={s.lang === k} onClick={() => {s.setLang(k); close();}}><span className="g">{l}</span>{s.lang === k && <Icon name="check"/>}</button>)}</div>
      </Modal>}
      {panel === 'notifications' && <Modal title="Notifications" onClose={close} closeLabel="Close">
        {s.notifications.length ? s.notifications.map(n => <div className="notification-item" key={n.id}><b>{n.title}</b><p className="m">{n.body}</p><small className="m">{ago(n.at)}</small></div>) : <p className="m">You're all caught up.</p>}
      </Modal>}
      {panel === 'account' && <Modal title="Your account" onClose={close} closeLabel="Close">
        <div className="account-menu-profile"><span className="avatar">{s.name.charAt(0)}</span><div><b>{s.name}</b><div className="m">{s.member ? 'Swad One member' : 'Free account'}</div></div></div>
        <div className="panel-list">
          <Link className="panel-item" to="/account" onClick={close}><Icon name="user"/>{t('account')}<Icon name="chevronR"/></Link>
          <Link className="panel-item" to="/orders" onClick={close}><Icon name="bag"/>{t('orders')}<Icon name="chevronR"/></Link>
          <Link className="panel-item" to="/account#addresses" onClick={close}><Icon name="bookmark"/>Saved addresses<Icon name="chevronR"/></Link>
          <Link className="panel-item" to="/account#favourites" onClick={close}><Icon name="heart"/>Favourites<Icon name="chevronR"/></Link>
          <button className="panel-item" onClick={() => {setPanel("notifications");s.markNotificationsRead();}}><Icon name="bell"/><span className="g">Notifications</span>{unread>0&&<span className="notification-count">{unread} unread</span>}</button>
          <Link className="panel-item" to="/account/services" onClick={close}><Icon name="sliders"/>More services<Icon name="chevronR"/></Link>
          <Link className="panel-item" to="/account#one" onClick={close}><Icon name="crown"/>Swad One<Icon name="chevronR"/></Link>
          <div className="panel-item"><Icon name="leaf"/><span className="g">{t('vegMode')}</span><Switch checked={s.vegMode} label="Veg mode" onChange={s.toggleVegMode}/></div>
          <button className="panel-item" onClick={s.toggleTheme}><Icon name={s.theme === 'dark' ? 'sun' : 'moon'}/>{s.theme === 'dark' ? 'Light theme' : 'Dark theme'}</button>
          <button className="panel-item" onClick={() => setPanel('language')}><Icon name="globe"/>Language</button>
          <button className="panel-item" onClick={() => setPanel('display')}><span aria-hidden="true" className="display-icon">Aa</span>Display size</button>
          <Link className="panel-item" to="/help" onClick={close}><Icon name="help"/>Help &amp; support<Icon name="chevronR"/></Link>
          <button className="panel-item" style={{color:'var(--bad)'}} onClick={() => {close(); s.signOut(); nav('/');}}><Icon name="logout"/>Sign out</button>
        </div>
      </Modal>}
    </header>
  );
}
