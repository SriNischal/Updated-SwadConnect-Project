import type { ReactNode } from 'react';

/** Card row used by Offers, Ads and Staff. */
export function ListCard({ children, actions }: { children: ReactNode; actions: ReactNode }) {
  return (
    <div className="card">
      <div className="dish" style={{ border: 0, padding: 0 }}>
        <div className="g">{children}</div>
        {actions}
      </div>
    </div>
  );
}

export function PageHead({ title, action }: { title: string; action?: ReactNode }) {
  return (
    <div className="head" style={{ alignItems: 'end', marginBottom: '1rem' }}>
      <h1>{title}</h1>
      {action}
    </div>
  );
}
