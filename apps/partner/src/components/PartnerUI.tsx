import type { ReactNode } from 'react';
import { PartnerIcon, type PartnerIconName } from './PartnerIcon';

export function PartnerHeading({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="partner-page-heading">
    <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
    {children && <div className="partner-heading-actions">{children}</div>}
  </div>;
}
export function PartnerSection({ title, description, icon, actions }: { title: string; description?: string; icon?: PartnerIconName; actions?: ReactNode }) {
  return <div className="partner-section-heading">
    <div className="partner-section-title">
      {icon && <span className="partner-section-icon"><PartnerIcon name={icon}/></span>}
      <div><h2>{title}</h2>{description && <p className="m">{description}</p>}</div>
    </div>
    {actions && <div className="partner-section-actions">{actions}</div>}
  </div>;
}
export function PartnerMetric({ label, value, hint, icon, tone = 'neutral' }: { label: string; value: ReactNode; hint?: ReactNode; icon: PartnerIconName; tone?: 'neutral' | 'accent' | 'positive' | 'warning' }) {
  return <div className={`card partner-metric partner-metric--${tone}`}>
    <div className="partner-metric-top"><span className="partner-metric-icon"><PartnerIcon name={icon}/></span><span className="stat-label">{label}</span></div>
    <strong className="partner-metric-value">{value}</strong>
    {hint !== undefined && <div className="partner-metric-hint">{hint}</div>}
  </div>;
}
export function PartnerSearch({ label, value, onChange, placeholder }: { label: string; value: string; onChange: (v: string) => void; placeholder: string }) {
  return <label className="partner-search">
    <span className="sr-only">{label}</span><PartnerIcon name="search"/>
    <input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/>
  </label>;
}
