import type { CSSProperties, ReactNode } from 'react';

export function Empty({ children, style }: { children: ReactNode; style?: CSSProperties }) {
  return (
    <div className="empty" style={style}>
      {children}
    </div>
  );
}
