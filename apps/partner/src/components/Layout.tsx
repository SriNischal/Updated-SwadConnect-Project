import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { DisplaySettings, Modal, SignedOut, useApplyTheme, useMeasuredHeight } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import { PartnerIcon, type PartnerIconName } from './PartnerIcon';

type NavItem = { to: string; label: string; mobileLabel?: string; icon: PartnerIconName };
const items: NavItem[] = [
  { to: '/', label: 'Overview', mobileLabel: 'Home', icon: 'home' },
  { to: '/orders', label: 'Orders', icon: 'orders' },
  { to: '/menu', label: 'Menu', icon: 'menu' },
  { to: '/reviews', label: 'Reviews', icon: 'star' },
  { to: '/insights', label: 'Insights', icon: 'insights' },
  { to: '/payouts', label: 'Payouts', icon: 'wallet' },
  { to: '/offers', label: 'Offers', icon: 'tag' },
  { to: '/ads', label: 'Ads', icon: 'ads' },
  { to: '/staff', label: 'Staff', icon: 'staff' },
  { to: '/tools', label: 'Business tools', icon: 'insights' },
  { to: '/help', label: 'Help', icon: 'help' },
  { to: '/profile', label: 'Restaurant profile', icon: 'store' },
];
function DesktopNavigation({ jobs }: { jobs: number }) {
  return <nav className="partner-side-navigation" aria-label="Partner navigation">
    {items.map(item=><NavLink key={item.to} end={item.to==='/'} to={item.to} title={item.label} aria-label={item.label}>
      <PartnerIcon name={item.icon}/><span className="partner-nav-label">{item.label}</span>
      {item.to==='/orders' && jobs>0 && <span className="partner-nav-count" aria-label={`${jobs} new orders`}>{jobs}</span>}
    </NavLink>)}
  </nav>;
}
function Brand() {
  return <span className="partner-brand"><span className="partner-brand-word">Swad<b>Connect</b></span><small>Restaurant partner</small></span>;
}

export default function Layout() {
  const s=usePartner();
  useApplyTheme(s.theme);
  return s.signedOut ? <div className="partner-signed-out"><SignedOut label={`Sign in as ${s.p.name}`} onSignIn={s.signIn}/></div> : <PartnerShell/>;
}

function PartnerShell() {
  const s=usePartner();
  const { pathname }=useLocation();
  const [collapsed,setCollapsed]=useState(false);
  const [more,setMore]=useState(false);
  const [account,setAccount]=useState(false);
  const [display,setDisplay]=useState(false);
  const headerRef=useRef<HTMLElement>(null);
  const navRef=useRef<HTMLElement>(null);
  useMeasuredHeight(headerRef,'--header-space');
  useMeasuredHeight(navRef,'--nav-space');
  useEffect(()=>{window.scrollTo(0,0);setMore(false);setAccount(false);},[pathname]);

  const current=items.find(item=>(item.to===pathname||(item.to!=="/"&&pathname.startsWith(item.to+"/"))));
  const jobs=s.newOrderCount??s.orders.filter(o=>o.st==='placed').length;
  const initials=s.p.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase() || 'R';
  const otherActive=items.slice(3).some(item=>(item.to===pathname||(item.to!=="/"&&pathname.startsWith(item.to+"/"))));
  const next=s.theme==='dark'?'light':'dark';

  return <div className={`partner-shell${collapsed?' partner-sidebar-collapsed':''}`}>
    <a className="partner-skip" href="#partner-main">Skip to content</a>
    <aside className="partner-sidebar">
      <Link to="/" className="partner-sidebar-brand" aria-label="SwadConnect partner home">{collapsed?<span className="partner-monogram">S</span>:<Brand/>}</Link>
      <button className="partner-collapse" onClick={()=>setCollapsed(v=>!v)} aria-expanded={!collapsed} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} title={collapsed?'Expand sidebar':'Collapse sidebar'}>
        <PartnerIcon name={collapsed?'expand':'collapse'}/><span className="partner-nav-label">{collapsed?'Expand':'Collapse sidebar'}</span>
      </button>
      <DesktopNavigation jobs={jobs}/>
    </aside>
    <div className="partner-workspace">
      <header className="partner-topbar" ref={headerRef}>
        <div className="partner-topbar-left">
          <Link className="partner-mobile-brand" to="/" aria-label="SwadConnect partner home"><Brand/></Link>
          <div className="partner-breadcrumb"><span>Restaurant partner</span><PartnerIcon name="chevron"/><b>{current?.label??'Home'}</b></div>
        </div>
        <div className="partner-topbar-actions">
          <span className={`partner-status-pill${(s.approved&&s.accepting)?' online':''}`}><span className="status-dot"/>{!s.approved?'Pending':s.accepting?'Open':'Closed'}</span>
          <button className="icon partner-theme" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} onClick={s.toggleTheme}><PartnerIcon name={s.theme==='dark'?'sun':'moon'}/></button>
          <button className="partner-account-button" onClick={()=>{setMore(false);setAccount(true);}} aria-label="Restaurant account" aria-expanded={account}>
            <span className="partner-avatar" aria-hidden="true">{initials}</span><span className="partner-account-name">{s.p.name}</span><PartnerIcon name="down"/>
          </button>
        </div>
      </header>
      <main className={`partner-main partner-page-${current?.icon??'home'}`} id="partner-main" tabIndex={-1}>
        {!s.approved && pathname!=='/' && <div className="partner-verification">
          <span className="partner-section-icon"><PartnerIcon name="shield"/></span><div><b>Awaiting approval</b><p className="m">Complete your profile while SwadConnect reviews your kitchen.</p></div>
          <Link className="btn alt sm" to="/profile">Restaurant profile <PartnerIcon name="chevron"/></Link>
        </div>}
        <Outlet/>
      </main>
    </div>
    <nav className="partner-bottom-nav" ref={navRef} aria-label="Quick navigation">
      {items.slice(0,3).map(item=><NavLink to={item.to} key={item.to} end={item.to==='/'} aria-label={item.label}>
        <span className="partner-bottom-icon"><PartnerIcon name={item.icon}/>{item.to==='/orders'&&jobs>0&&<span className="partner-bottom-count">{jobs}</span>}</span>
        <span>{item.mobileLabel??item.label}</span>
      </NavLink>)}
      <button className={otherActive||more?'active':''} aria-expanded={more} onClick={()=>{setAccount(false);setMore(v=>!v);}}><PartnerIcon name="more"/><span>More</span></button>
    </nav>
    {more&&<Modal title="More" closeLabel="Close" onClose={()=>setMore(false)}>
      <nav className="partner-menu-links" aria-label="More pages">{items.slice(3).map(item=><NavLink key={item.to} to={item.to} onClick={()=>setMore(false)}><PartnerIcon name={item.icon}/><span>{item.label}</span><PartnerIcon name="chevron"/></NavLink>)}</nav>
    </Modal>}
    {account&&<Modal title="Restaurant account" closeLabel="Close" onClose={()=>setAccount(false)}>
      <div className="partner-account-summary"><span className="partner-avatar">{initials}</span><div><b>{s.p.name}</b><p className="m">{s.p.area} · {s.p.city}</p></div></div>
      <div className="partner-menu-links">
        <Link to="/profile" onClick={()=>setAccount(false)}><PartnerIcon name="profile"/><span>Restaurant profile</span><PartnerIcon name="chevron"/></Link>
        <button onClick={()=>{setAccount(false);setDisplay(true);}}><PartnerIcon name="display"/><span>Display size</span><PartnerIcon name="chevron"/></button>
        <button onClick={()=>{s.toggleTheme();setAccount(false);}}><PartnerIcon name={s.theme==='dark'?'sun':'moon'}/><span>Switch to {next} theme</span></button>
        <button className="partner-signout" onClick={()=>{setAccount(false);s.signOut();}}><PartnerIcon name="logout"/><span>Sign out</span></button>
      </div>
    </Modal>}
    {display&&<DisplaySettings onClose={()=>setDisplay(false)}/>}
  </div>;
}
