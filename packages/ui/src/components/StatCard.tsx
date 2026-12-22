import type { ReactNode } from 'react';

export function StatCard({ label, value, hint }: { label: string; value: ReactNode; hint?: ReactNode }) {
  return (
    <div className="card stat-card">
      <span className="stat-label">{label}</span>
      <div className="big">{value}</div>
      {hint !== undefined && <div className="m">{hint}</div>}
    </div>
  );
}
