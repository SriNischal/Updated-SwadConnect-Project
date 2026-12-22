import type { ReactNode } from 'react';
import { RiderIcon, type RiderIconName } from './RiderIcon';

export function RiderHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="rider-page-heading">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {children && <div className="rider-heading-actions">{children}</div>}
  </div>;
}
export function RiderSection({ title, description, icon, actions }: { title: string; description?: string; icon?: RiderIconName; actions?: ReactNode }) {
  return <div className="rider-section-heading">
    <div className="rider-section-title">
      {icon && <span className="rider-section-icon"><RiderIcon name={icon}/></span>}
      <div><h2>{title}</h2>{description && <p className="m">{description}</p>}</div>
    </div>
    {actions && <div className="rider-section-actions">{actions}</div>}
  </div>;
}
export function RiderMetric({ label, value, hint, icon, tone = 'neutral' }: { label: string; value: ReactNode; hint?: ReactNode; icon: RiderIconName; tone?: 'neutral' | 'accent' | 'positive' | 'warning' }) {
  return <div className={`card rider-metric rider-metric--${tone}`}>
    <div className="rider-metric-top"><span className="rider-metric-icon"><RiderIcon name={icon}/></span><span className="stat-label">{label}</span></div>
    <strong className="rider-metric-value">{value}</strong>
    {hint !== undefined && <div className="rider-metric-hint">{hint}</div>}
  </div>;
}
export function RiderSearch({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return <label className="rider-search">
    <span className="sr-only">{label}</span><RiderIcon name="search"/>
    <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/>
  </label>;
}
