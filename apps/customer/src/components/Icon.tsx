import type { CSSProperties } from 'react';

/** Minimal stroke icon set (24×24, currentColor). */
const P: Record<string, string> = {
  flame: 'M12 3c1 3 4 5 4 9a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-2-5 0-8z',
  image: 'M4 5h16v14H4z M4 16l5-5 4 4 3-3 4 4 M16 10a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3z',
  bookmark: 'M6 4h12v16l-6-4-6 4z',
  locate: 'M12 2v3 M12 19v3 M2 12h3 M19 12h3 M12 19a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M12 14a2 2 0 1 0 0-4 2 2 0 0 0 0 4z',
  pin: 'M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z M12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
  chevron: 'M6 9l6 6 6-6',
  chevronR: 'M9 6l6 6-6 6',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z',
  bell: 'M6 16V11a6 6 0 1 1 12 0v5l1.5 2h-15z M10 20a2 2 0 0 0 4 0',
  bag: 'M5 8h14l-1 12H6z M9 8V6a3 3 0 0 1 6 0v2',
  star: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 7v5l3 2',
  timer: 'M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M12 9v4 M9 2h6',
  leaf: 'M5 19c0-9 6-14 15-14 0 9-5 15-14 15 M5 19c3-4 6-7 10-9',
  egg: 'M12 3c-3.5 0-6 6-6 10a6 6 0 0 0 12 0c0-4-2.5-10-6-10z',
  percent: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9 15l6-6 M9.5 9.5h.01 M14.5 14.5h.01',
  rupee: 'M7 5h10 M7 9h10 M7 5h3a4 4 0 0 1 0 8H7l7 7',
  sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2 2.2.8-2.2.8L19 22l-.8-2.2-2.2-.8 2.2-.8z',
  ticket: 'M3 8a2 2 0 0 0 0 4v0a2 2 0 0 0 0 4v2h18v-2a2 2 0 0 1 0-4 2 2 0 0 1 0-4V6H3z M9 6v12',
  search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z M20 20l-4-4',
  heart: 'M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z',
  arrowR: 'M5 12h14 M13 6l6 6-6 6',
  arrowL: 'M19 12H5 M11 6l-6 6 6 6',
  check: 'M5 12l5 5 9-10',
  x: 'M6 6l12 12 M18 6L6 18',
  phone: 'M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z',
  bike: 'M6 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 18a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 15l4-7h4l4 7 M14 8l-2-3h-2',
  shield: 'M12 3l7 3v5c0 5-3 8.5-7 10-4-1.5-7-5-7-10V6z M9 12l2 2 4-4',
  home: 'M4 11l8-7 8 7v9h-5v-6H9v6H4z',
  briefcase: 'M4 8h16v11H4z M9 8V5h6v3 M4 13h16',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M4 21a8 8 0 0 1 16 0',
  wallet: 'M4 7h15v12H4z M4 7l11-3v3 M16 13h.01',
  crown: 'M4 18h16 M4 18L3 8l5 4 4-6 4 6 5-4-1 10',
  gift: 'M4 11h16v9H4z M3 7h18v4H3z M12 7v13 M12 7c-2-4-6-3-5 0 M12 7c2-4 6-3 5 0',
  users: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z M2 20a7 7 0 0 1 14 0 M16 4.5a3.5 3.5 0 0 1 0 6.5 M18 14a6 6 0 0 1 4 6',
  calendar: 'M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4',
  help: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.7 M12 17h.01',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M12 2v2 M12 20v2 M4.9 4.9l1.4 1.4 M17.7 17.7l1.4 1.4 M2 12h2 M20 12h2 M4.9 19.1l1.4-1.4 M17.7 6.3l1.4-1.4',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4 8 8 0 1 0 20 14.5z',
  logout: 'M15 4h4v16h-4 M10 8l-4 4 4 4 M6 12h10',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  repeat: 'M4 12a7 7 0 0 1 12-5l2 2 M20 12a7 7 0 0 1-12 5l-2-2 M18 4v5h-5 M6 20v-5h5',
  share: 'M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6z M8.6 13.5l6.8 4 M15.4 6.5l-6.8 4',
  dumbbell: 'M6 7v10 M3 9v6 M18 7v10 M21 9v6 M6 12h12',
  sliders: 'M4 7h16 M4 17h16 M9 4v6 M15 14v6',
  sort: 'M7 4v16 M4 17l3 3 3-3 M13 6h7 M13 11h5 M13 16h3',
  chat: 'M4 5h16v11H9l-5 4z',
};

export type IconName = keyof typeof P;

export function Icon({ name, size = 18, style, filled }: { name: IconName | string; size?: number; style?: CSSProperties; filled?: boolean }) {
  return (
    <svg className="ico" viewBox="0 0 24 24" width={size} height={size} style={style} fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? ''} />
    </svg>
  );
}
