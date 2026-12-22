import type { SVGProps } from 'react';

const paths = {
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2z M9 8h6 M9 12h6 M9 16h4',
  menu: 'M5 3h14v18H5z M9 7h6 M9 11h6 M9 15h4',
  insights: 'M4 3v17h17 M8 16v-5 M13 16V7 M18 16V4',
  star: 'M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1-5.4-2.9-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z',
  tag: 'M3 4h9l9 9-8 8-10-10z M7 8h.01',
  ads: 'M3 9h5l11-5v16L8 15H3z M8 15l2 6h3l-2-5',
  staff: 'M9 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M2 21v-2a7 7 0 0 1 14 0v2 M17 5a3 3 0 0 1 0 6 M18 14a5 5 0 0 1 4 5v2',
  plus: 'M12 5v14 M5 12h14',
  edit: 'M4 16 16 4l4 4L8 20H4z M13 7l4 4',
  trash: 'M4 6h16 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7 M14 10v7',
  download: 'M12 4v12 M7 11l5 5 5-5 M4 16v5h16v-5',
  image: 'M3 4h18v16H3z M7 9a2 2 0 1 0 4 0 2 2 0 0 0-4 0 M3 17l5-5 4 4 4-6 5 7',
  home: 'M3 10 12 3l9 7v11h-6v-7H9v7H3z',
  deliveries: 'M3 7h12v11H3z M15 10h3l3 4v4h-6 M7 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4 M18 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4',
  wallet: 'M3 6h18v14H3z M3 6l14-3v3 M16 13h5 M17 13h.01',
  reward: 'M8 4h8v7a4 4 0 0 1-8 0z M8 5H4v3a4 4 0 0 0 4 4 M16 5h4v3a4 4 0 0 1-4 4 M12 15v4 M8 20h8',
  profile: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M4 21v-2a8 8 0 0 1 16 0v2',
  help: 'M4 13v-2a8 8 0 0 1 16 0v2 M4 12h3v7H4a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2 M20 12h-3v7h3a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2 M17 19v1a2 2 0 0 1-2 2h-3',
  more: 'M5 12h.01 M12 12h.01 M19 12h.01',
  chevron: 'M9 18l6-6-6-6',
  down: 'M6 9l6 6 6-6',
  money: 'M5 5h14 M5 9h14 M8 5c7 0 7 9 0 9H5l10 7',
  clock: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l3 2',
  check: 'M5 12l4 4L19 6',
  shield: 'M12 3l8 3v6c0 5-4 8-8 10-4-2-8-5-8-10V6z M8 12l3 3 5-6',
  pin: 'M12 22s8-8 8-13a8 8 0 0 0-16 0c0 5 8 13 8 13z M12 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  store: 'M3 9l2-5h14l2 5v3a3 3 0 0 1-6 0 3 3 0 0 1-6 0 3 3 0 0 1-6 0z M5 15v6h14v-6 M3 9h18 M10 21v-6h4v6',
  navigate: 'M21 3 3 10l7 4 4 7z M10 14 21 3',
  power: 'M12 2v10 M6 5a8 8 0 1 0 12 0',
  bank: 'M3 10 12 4l9 6H3z M5 12v6 M10 12v6 M14 12v6 M19 12v6 M3 21h18',
  document: 'M5 3h10l4 4v14H5z M15 3v5h4 M8 12h8 M8 16h5',
  upload: 'M12 16V4 M7 9l5-5 5 5 M4 15v6h16v-6',
  phone: 'M7 3 4 4c-2 2 1 9 5 13s11 7 13 5l1-4-5-3-3 2a16 16 0 0 1-8-8l2-3z',
  search: 'M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15 M16 16l5 5',
  sun: 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10 M12 2v2 M12 20v2 M2 12h2 M20 12h2 M5 5l1.5 1.5 M17.5 17.5 19 19 M19 5l-1.5 1.5 M6.5 17.5 5 19',
  moon: 'M21 14a9 9 0 0 1-11-11 9 9 0 1 0 11 11z',
  logout: 'M10 4H4v16h6 M9 12h12 M17 8l4 4-4 4',
  display: 'M3 18l5-12 5 12 M5 14h6 M15 18l3-8 3 8 M16 15h4',
  collapse: 'M4 4h16v16H4z M9 4v16 M16 9l-3 3 3 3',
  expand: 'M4 4h16v16H4z M9 4v16 M13 9l3 3-3 3',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M10 21h4',
  alert: 'M12 3 2 21h20z M12 9v5 M12 17h.01',
  bolt: 'M13 2 4 14h7l-1 8 10-12h-8z',
} as const;
export type PartnerIconName = keyof typeof paths;

export function PartnerIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: PartnerIconName }) {
  return <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth={name === 'more' ? 3 : 1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false" {...props}>
    <path d={paths[name]}/>
  </svg>;
}
