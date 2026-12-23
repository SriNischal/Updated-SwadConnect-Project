import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { DisplaySettings, Modal, SignedOut, useApplyTheme, useMeasuredHeight } from '@swad/ui';
import { useAdmin } from '../store/useAdminStore';
import { pendingCounts } from '../store/selectors';
import { AdminIcon, type IconName } from './AdminIcon';

type NavItem = { to:string; label:string; icon:IconName; count?:number };
type NavGroup = { label:string; items:NavItem[] };
function Navigation({ groups, onNavigate, label }: { groups:NavGroup[]; onNavigate?:()=>void; label:string }) {
  return <nav className="admin-navigation" aria-label={label}>
    {groups.map(g=><div className="admin-nav-group" key={g.label}>
      <div className="admin-nav-group-label">{g.label}</div>
      {g.items.map(item=><NavLink key={item.to} to={item.to} end={item.to==='/'} onClick={onNavigate} title={item.label} aria-label={item.label+(item.count?`, ${item.count} pending`:'')}>
        <AdminIcon name={item.icon}/><span className="admin-nav-label">{item.label}</span>{!!item.count&&<span className="admin-nav-count">{item.count}</span>}
      </NavLink>)}
    </div>)}
  </nav>;
}

export default function Layout() {
  const s = useAdmin();
  useApplyTheme(s.theme);
  return s.signedOut ? <div className="admin-signed-out"><SignedOut label="Sign in as Admin" onSignIn={s.signIn}/></div> : <AdminShell/>;
}

function AdminShell(){
  const s=useAdmin();
  const { pathname }=useLocation();
  const [collapsed,setCollapsed]=useState(false);
  const [menuOpen,setMenuOpen]=useState(false);
  const [accountOpen,setAccountOpen]=useState(false);
  const [displayOpen,setDisplayOpen]=useState(false);
  const accountRef=useRef<HTMLDivElement>(null);
  const accountButton=useRef<HTMLButtonElement>(null);
  const headerRef=useRef<HTMLElement>(null);
  useMeasuredHeight(headerRef,'--header-space');
  useEffect(()=>{window.scrollTo(0,0);setMenuOpen(false);setAccountOpen(false);},[pathname]);
  useEffect(()=>{
    if(!accountOpen)return;
    const outside=(e:MouseEvent)=>{if(!accountRef.current?.contains(e.target as Node))setAccountOpen(false);};
    const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'){setAccountOpen(false);accountButton.current?.focus();}};
    document.addEventListener('click',outside);document.addEventListener('keydown',escape);
    return()=>{document.removeEventListener('click',outside);document.removeEventListener('keydown',escape);};
  },[accountOpen]);
  const p=pendingCounts(s);
  const groups:NavGroup[]=[
    {label:'Operations',items:[
      {to:'/',label:'Dashboard',icon:'dashboard'},
      {to:'/orders',label:'Orders',icon:'orders',count:p.unassigned},
      {to:'/restaurants',label:'Restaurants',icon:'restaurants',count:p.restaurants},
      {to:'/riders',label:'Riders',icon:'riders',count:p.riders},
      {to:'/customers',label:'Customers',icon:'customers'},
    ]},
    {label:'Management',items:[
      {to:'/payouts',label:'Payouts',icon:'payouts'},
      {to:'/support',label:'Support',icon:'support',count:p.tickets},
      {to:'/settings',label:'Settings',icon:'settings'},
      {to:'/tools',label:'Platform tools',icon:'activity'},
    ]},
  ];
  const current=groups.flatMap(g=>g.items).find(i=>(i.to===pathname||(i.to!=="/"&&pathname.startsWith(i.to+"/"))));
  const next=s.theme==='dark'?'light':'dark';
  const brand=<span className="admin-brand"><span className="admin-brand-word">Swad<b>Connect</b></span><span className="admin-brand-caption">Admin console</span></span>;
  return <div className={`admin-shell${collapsed?' sidebar-collapsed':''}`}>
    <a className="admin-skip-link" href="#admin-main">Skip to content</a>
    <aside className="admin-sidebar" aria-label="Admin sidebar">
      <NavLink end to="/" className="admin-brand-link" aria-label="SwadConnect dashboard">{collapsed?<span className="admin-monogram" aria-hidden="true">S</span>:brand}</NavLink>
      <Navigation groups={groups} label="Admin navigation"/>
      <div className="admin-sidebar-footer">
        <button className="admin-sidebar-toggle" onClick={()=>setCollapsed(v=>!v)} aria-label={collapsed?'Expand sidebar':'Collapse sidebar'} aria-expanded={!collapsed} title={collapsed?'Expand sidebar':'Collapse sidebar'}>
          <AdminIcon name={collapsed?'expand':'collapse'}/><span className="admin-nav-label">{collapsed?'Expand':'Collapse sidebar'}</span>
        </button>
      </div>
    </aside>
    <div className="admin-workspace">
      <header className="admin-topbar" ref={headerRef}>
        <div className="admin-topbar-left">
          <button className="icon admin-menu-trigger" onClick={()=>{setAccountOpen(false);setMenuOpen(true);}} aria-label="Open navigation" aria-expanded={menuOpen}><AdminIcon name="menu"/></button>
          <NavLink end to="/" className="admin-mobile-brand" aria-label="SwadConnect dashboard">{brand}</NavLink>
          <div className="admin-breadcrumb"><span>Admin console</span><AdminIcon name="chevron"/><b>{current?.label??'Dashboard'}</b></div>
        </div>
        <div className="admin-topbar-actions">
          <button className="icon admin-theme-trigger" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} onClick={s.toggleTheme}><AdminIcon name={s.theme==='dark'?'sun':'moon'}/></button>
          <div className="admin-account" ref={accountRef}>
            <button className="admin-account-button" ref={accountButton} aria-expanded={accountOpen} aria-label="Admin account" onClick={()=>{setMenuOpen(false);setAccountOpen(v=>!v);}}>
              <span className="admin-account-avatar" aria-hidden="true">A</span><span className="admin-account-copy"><b>Admin</b><small>Account</small></span><AdminIcon name="down"/>
            </button>
            {accountOpen&&<div className="admin-account-pop pop">
              <button onClick={()=>{setAccountOpen(false);setDisplayOpen(true);}}><AdminIcon name="display"/> Display size</button>
              <button className="admin-account-theme" onClick={()=>{setAccountOpen(false);s.toggleTheme();}}><AdminIcon name={s.theme==='dark'?'sun':'moon'}/> Switch to {next} theme</button>
              <button className="danger-text" onClick={()=>{setAccountOpen(false);s.signOut();}}><AdminIcon name="logout"/> Sign out</button>
            </div>}
          </div>
        </div>
      </header>
      <main className={`admin-main admin-page-${current?.icon??'dashboard'}`} id="admin-main" tabIndex={-1}><Outlet/></main>
    </div>
    {menuOpen&&<Modal title="Admin navigation" onClose={()=>setMenuOpen(false)} closeLabel="Close menu"><div className="admin-navigation-menu"><Navigation groups={groups} label="Mobile admin navigation" onNavigate={()=>setMenuOpen(false)}/></div></Modal>}
    {displayOpen&&<DisplaySettings onClose={()=>setDisplayOpen(false)}/>}
  </div>;
}
