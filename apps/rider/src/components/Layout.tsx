import { CONNECTED, connected } from '../services/connected';
import { useEffect, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { RiderLocationShare, DisplaySettings, Modal, SignedOut, useApplyTheme, useMeasuredHeight } from '@swad/ui';
import { activeDelivery, isVerified, useRider } from '../store/useRiderStore';
import { RiderIcon, type RiderIconName } from './RiderIcon';

type NavItem = { to: string; label: string; mobileLabel?: string; icon: RiderIconName };
const items: NavItem[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/deliveries', label: 'Deliveries', mobileLabel: 'Jobs', icon: 'deliveries' },
  { to: '/earnings', label: 'Earnings', mobileLabel: 'Pay', icon: 'wallet' },
  { to: '/incentives', label: 'Incentives', icon: 'reward' },
  { to: '/profile', label: 'Profile', icon: 'profile' },
  { to: '/tools', label: 'Rider tools', icon: 'shield' },
  { to: '/help', label: 'Help', icon: 'help' },
];
function DesktopNavigation({ jobs }: { jobs: number }) {
  return <nav className="rider-side-navigation" aria-label="Rider navigation">
    {items.map(item=><NavLink key={item.to} end={item.to==='/'} to={item.to} title={item.label} aria-label={item.label}>
      <RiderIcon name={item.icon}/><span className="rider-nav-label">{item.label}</span>
      {item.to==='/deliveries' && jobs>0 && <span className="rider-nav-count" aria-label={`${jobs} ongoing jobs`}>{jobs}</span>}
    </NavLink>)}
  </nav>;
}
function Brand() {
  return <span className="rider-brand"><span className="rider-brand-word">Swad<b>Connect</b></span><small>Delivery partner</small></span>;
}

export default function Layout() {
  const s=useRider();
  useApplyTheme(s.theme);
  return s.signedOut ? <div className="rider-signed-out"><SignedOut label={`Sign in as ${s.p.name}`} onSignIn={s.signIn}/></div> : <RiderShell/>;
}

function RiderShell() {
  const s=useRider();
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
  const active=activeDelivery(s);
  const hasJob=!!active;
  const requests=s.orders.filter(o=>o.st==='req').length;
  const jobs=(hasJob?1:0)+requests;
  const initials=s.p.name.trim().split(/\s+/).slice(0,2).map(w=>w[0]||'').join('').toUpperCase() || 'R';
  const otherActive=items.slice(3).some(item=>(item.to===pathname||(item.to!=="/"&&pathname.startsWith(item.to+"/"))));
  const next=s.theme==='dark'?'light':'dark';

  return <div className={`rider-shell${collapsed?' rider-sidebar-collapsed':''}`}>
    <a className="rider-skip" href="#rider-main">Skip to content</a>
    <aside className="rider-sidebar">
      <Link to="/" className="rider-sidebar-brand" aria-label="SwadConnect rider home">{collapsed?<span className="rider-monogram">S</span>:<Brand/>}</Link>
      <DesktopNavigation jobs={jobs}/>
      <button className="rider-collapse" onClick={()=>setCollapsed(v=>!v)} aria-expanded={!collapsed} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} title={collapsed?'Expand sidebar':'Collapse sidebar'}>
        <RiderIcon name={collapsed?'expand':'collapse'}/><span className="rider-nav-label">{collapsed?'Expand':'Collapse sidebar'}</span>
      </button>
    </aside>
    <div className="rider-workspace">
      <header className="rider-topbar" ref={headerRef}>
        <div className="rider-topbar-left">
          <Link className="rider-mobile-brand" to="/" aria-label="SwadConnect rider home"><Brand/></Link>
          <div className="rider-breadcrumb"><span>Delivery partner</span><RiderIcon name="chevron"/><b>{current?.label??'Home'}</b></div>
        </div>
        <div className="rider-topbar-actions">
          <span className={`rider-status-pill${s.online?' online':''}`}><span className="status-dot"/>{s.online?'Online':'Offline'}</span>
          <button className="icon rider-theme" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} onClick={s.toggleTheme}><RiderIcon name={s.theme==='dark'?'sun':'moon'}/></button>
          <button className="rider-account-button" onClick={()=>{setMore(false);setAccount(true);}} aria-label="Rider account" aria-expanded={account}>
            <span className="rider-avatar" aria-hidden="true">{initials}</span><span className="rider-account-name">{s.p.name}</span><RiderIcon name="down"/>
          </button>
        </div>
      </header>
      <main className={`rider-main rider-page-${current?.icon??'home'}`} id="rider-main" tabIndex={-1}>
        {!isVerified(s) && pathname!=='/profile' && <div className="rider-verification">
          <span className="rider-section-icon"><RiderIcon name="shield"/></span><div><b>Verify your documents</b><p className="m">Complete verification before going online.</p></div>
          <Link className="btn alt sm" to="/profile">Open profile <RiderIcon name="chevron"/></Link>
        </div>}
        {CONNECTED&&active&&<RiderLocationShare key={active.id} client={connected} orderId={active.id} destination={active.st==='picked'||active.st==='atCust'?active.ca:active.ra}/>}
        <Outlet/>
      </main>
    </div>
    <nav className="rider-bottom-nav" ref={navRef} aria-label="Quick navigation">
      {items.slice(0,3).map(item=><NavLink to={item.to} key={item.to} end={item.to==='/'} aria-label={item.label}>
        <span className="rider-bottom-icon"><RiderIcon name={item.icon}/>{item.to==='/deliveries'&&jobs>0&&<span className="rider-bottom-count">{jobs}</span>}</span>
        <span>{item.mobileLabel??item.label}</span>
      </NavLink>)}
      <button className={otherActive||more?'active':''} aria-expanded={more} onClick={()=>{setAccount(false);setMore(v=>!v);}}><RiderIcon name="more"/><span>More</span></button>
    </nav>
    {more&&<Modal title="More" closeLabel="Close" onClose={()=>setMore(false)}>
      <nav className="rider-menu-links" aria-label="More pages">{items.slice(3).map(item=><NavLink key={item.to} to={item.to} onClick={()=>setMore(false)}><RiderIcon name={item.icon}/><span>{item.label}</span><RiderIcon name="chevron"/></NavLink>)}</nav>
    </Modal>}
    {account&&<Modal title="Rider account" closeLabel="Close" onClose={()=>setAccount(false)}>
      <div className="rider-account-summary"><span className="rider-avatar">{initials}</span><div><b>{s.p.name}</b><p className="m">{s.p.vehicle} · {s.p.city}</p></div></div>
      <div className="rider-menu-links">
        <Link to="/profile" onClick={()=>setAccount(false)}><RiderIcon name="profile"/><span>Profile</span><RiderIcon name="chevron"/></Link>
        <button onClick={()=>{setAccount(false);setDisplay(true);}}><RiderIcon name="display"/><span>Display size</span><RiderIcon name="chevron"/></button>
        <button onClick={()=>{s.toggleTheme();setAccount(false);}}><RiderIcon name={s.theme==='dark'?'sun':'moon'}/><span>Switch to {next} theme</span></button>
        <button className="rider-signout" onClick={()=>{setAccount(false);s.signOut();}}><RiderIcon name="logout"/><span>Sign out</span></button>
      </div>
    </Modal>}
    {display&&<DisplaySettings onClose={()=>setDisplay(false)}/>}
  </div>;
}
