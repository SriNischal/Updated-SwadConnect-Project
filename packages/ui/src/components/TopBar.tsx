import { useEffect, useId, useRef, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { DisplaySettings } from './DisplaySettings';
import { useMeasuredHeight } from '../hooks/useMeasuredHeight';

export interface NavItem {
  to: string;
  label: string;
  mobileLabel?: string;
  count?: number;
}
interface Props {
  pill: string;
  items: NavItem[];
  accountCaption: string;
  accountName: string;
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  onSignOut: () => void;
}

const primaryRoutes: Record<string, string[]> = {
  ADMIN: ['/', '/orders', '/restaurants'],
  PARTNER: ['/', '/orders', '/menu'],
  RIDER: ['/', '/deliveries', '/earnings'],
};
const paths: Record<string, string> = {
  '/': 'M3 10l9-7 9 7v11h-6v-7H9v7H3z',
  '/orders': 'M6 4h12v17l-3-2-3 2-3-2-3 2z M9 9h6 M9 13h6',
  '/restaurants': 'M3 9l2-5h14l2 5 M3 9h18v3a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z M5 15v6h14v-6',
  '/menu': 'M4 6h16 M4 12h16 M4 18h16 M4 6v.01 M4 12v.01 M4 18v.01',
  '/deliveries': 'M3 7h12v11H3z M15 10h3l3 4v4h-6 M7 18v.01 M18 18v.01 M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  '/earnings': 'M3 6h18v14H3z M3 6l14-3v3 M16 13h5',
  more: 'M4 12h.01 M12 12h.01 M20 12h.01',
};
function NavIcon({ name }: { name: string }) {
  return <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 4 : 1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.more} /></svg>;
}

export function TopBar({ pill, items, accountCaption, accountName, theme, onToggleTheme, onSignOut }: Props) {
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const [displayOpen, setDisplayOpen] = useState(false);
  const barRef = useRef<HTMLElement>(null);
  useMeasuredHeight(barRef, '--nav-space');
  const ref = useRef<HTMLDivElement>(null);
  const mobileRef = useRef<HTMLDivElement>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const moreId = useId();
  const moreNav = useRef<HTMLElement>(null);
  const { pathname } = useLocation();

  useEffect(() => {
    setMore(false);
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (more) moreNav.current?.querySelector<HTMLAnchorElement>('a')?.focus({ preventScroll: true });
  }, [more]);

  useEffect(() => {
    if (!open && !more) return;
    const onClick = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
      if (!mobileRef.current?.contains(e.target as Node)) setMore(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        setMore(false);
        if (more) menuButton.current?.focus();
      }
    };
    document.addEventListener('click', onClick);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('click', onClick);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, more]);

  const primary = (primaryRoutes[pill] ?? items.slice(0, 3).map((i) => i.to))
    .map((route) => items.find((i) => i.to === route))
    .filter((item): item is NavItem => !!item);
  const secondary = items.filter((i) => !primary.some((p) => p.to === i.to));
  const secondaryActive = secondary.some((i) => i.to === pathname);
  const secondaryCount = secondary.reduce((sum, i) => sum + (i.count ?? 0), 0);
  const next = theme === 'dark' ? 'light' : 'dark';

  return (
    <header className="top">
      <div className="brand"><span className="brand-name">Swad<b>Connect</b></span><span className="pill">{pill}</span></div>
      <nav className="desktop-nav" aria-label="Main navigation">
        {items.map((i) => (
          <NavLink key={i.to} to={i.to} end={i.to === '/'}>{i.label}{i.count ? <i>{i.count}</i> : null}</NavLink>
        ))}
      </nav>
      <div className="who">
        <div className="acct" ref={ref}>
          <button className="acctbtn" aria-expanded={open} onClick={() => { setMore(false); setOpen((o) => !o); }}>
            {accountCaption}<b>{accountName} ▾</b>
          </button>
          {open && <div className="pop"><button onClick={() => { setOpen(false); setDisplayOpen(true); }}>Display size</button><button className="danger-text" onClick={() => { setOpen(false); onSignOut(); }}>Sign out</button></div>}
        </div>
        <button className="icon" aria-label={`Switch to ${next} theme`} title={`Switch to ${next} theme`} onClick={onToggleTheme}>
          {theme === 'dark' ? '☀' : '☾'}
        </button>
      </div>
      <div className="mobile-nav-shell" ref={mobileRef}>
        {more && (
          <nav className="more-nav" ref={moreNav} id={moreId} aria-label="More pages">
            {secondary.map((i) => <NavLink key={i.to} to={i.to} end onClick={() => setMore(false)}>{i.label}{i.count ? <i>{i.count}</i> : null}</NavLink>)}
          </nav>
        )}
        <nav className="bottom-nav" ref={barRef} aria-label="Main navigation">
          {primary.map((i) => (
            <NavLink key={i.to} to={i.to} end={i.to === '/'} aria-label={i.mobileLabel ? i.label + (i.count ? `, ${i.count} pending` : '') : undefined} onClick={() => setMore(false)}>
              <NavIcon name={i.to} /><span>{i.mobileLabel ?? i.label}</span>{i.count ? <i>{i.count}</i> : null}
            </NavLink>
          ))}
          {secondary.length > 0 && (
            <button ref={menuButton} className={more || secondaryActive ? 'active' : ''} aria-expanded={more} aria-controls={more ? moreId : undefined} onClick={() => { setOpen(false); setMore((v) => !v); }}>
              <NavIcon name="more" /><span>More</span>{secondaryCount ? <i>{secondaryCount}</i> : null}
            </button>
          )}
        </nav>
      </div>
      {displayOpen && <DisplaySettings onClose={() => setDisplayOpen(false)} />}
    </header>
  );
}
