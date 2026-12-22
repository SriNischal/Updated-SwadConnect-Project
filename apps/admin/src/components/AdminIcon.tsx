import type { SVGProps } from 'react';

const paths = {
  dashboard: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6 M9 16h4',
  restaurants: 'M3 9l2-5h14l2 5v3a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z M5 15v6h14v-6 M3 9h18 M10 21v-6h4v6',
  riders: 'M3 7h12v11H3z M15 10h3l3 4v4h-6 M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  customers: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a7 7 0 0 1 7-7h2a7 7 0 0 1 7 7v2 M18 5a3 3 0 0 1 0 6',
  payouts: 'M3 6h18v14H3z M3 6l14-3v3 M16 13h5 M17 13h.01',
  support: 'M4 13v-2a8 8 0 0 1 16 0v2 M4 12h3v7H4a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2 M20 12h-3v7h3a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2 M17 19v1a2 2 0 0 1-2 2h-3',
  settings: 'M4 6h16 M4 12h16 M4 18h16 M8 3v6 M16 9v6 M10 15v6',
  menu: 'M4 6h16 M4 12h16 M4 18h16',
  collapse: 'M4 4h16v16H4z M9 4v16 M16 9l-3 3 3 3',
  expand: 'M4 4h16v16H4z M9 4v16 M13 9l3 3-3 3',
  chevron: 'M9 18l6-6-6-6',
  down: 'M6 9l6 6 6-6',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M19 5l-1.5 1.5 M6.5 17.5 5 19',
  moon: 'M21 14a9 9 0 0 1-11-11 9 9 0 1 0 11 11z',
  logout: 'M10 4H4v16h6 M9 12h12 M17 8l4 4-4 4',
  search: 'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15 M16 16l5 5',
  money: 'M5 5h14 M5 9h14 M8 5c7 0 7 9 0 9H5l10 7',
  activity: 'M3 12h4l3-7 4 14 3-7h4',
  percent: 'M19 5 5 19 M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6 M16 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  cancel: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M8 8l8 8 M16 8l-8 8',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
  check: 'M5 12l4 4L19 6',
  shield: 'M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12l3 3 5-6',
  reply: 'M9 10V5l-6 7 6 7v-5c7 0 10 1 12 5 0-7-4-9-12-9',
  plus: 'M12 5v14 M5 12h14',
  display: 'M3 18l5-12 5 12 M5 14h6 M15 18l3-8 3 8 M16 15h4',
} as const;
export type IconName = keyof typeof paths;

export function AdminIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: IconName }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}><path d={paths[name]} /></svg>;
}
