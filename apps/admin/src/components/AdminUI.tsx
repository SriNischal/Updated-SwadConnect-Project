import type { ReactNode } from 'react';
import { ChipTabs } from '@swad/ui';
import { AdminIcon, type IconName } from './AdminIcon';

export function PageHeader({ title, description, children }: { title: string; description?: string; children?: ReactNode }) {
  return <div className="admin-page-heading"><div><h1>{title}</h1>{description && <p className="admin-page-description">{description}</p>}</div>{children && <div className="admin-page-actions">{children}</div>}</div>;
}

export function Metric({ label, value, hint, icon, tone = 'neutral' }: { label: string; value: ReactNode; hint?: ReactNode; icon: IconName; tone?: 'neutral' | 'accent' | 'positive' | 'warning' }) {
  return <div className={`card admin-metric admin-metric--${tone}`}>
    <div className="metric-top"><span className="metric-icon"><AdminIcon name={icon}/></span><span className="stat-label">{label}</span></div>
    <div className="metric-value">{value}</div>
    {hint !== undefined && <span className="metric-hint">{hint}</span>}
  </div>;
}

type Option<T extends string> = { value: T; label: string; count?: number };
export function Filters<T extends string>({ label, value, options, onChange, compact = false }: { label: string; value: T; options: Option<T>[]; onChange: (v:T)=>void; compact?: boolean }) {
  return <div className={`admin-filters${compact?' admin-filters--compact':''}`}>
    <div className="admin-filter-chips" role="group" aria-label={label}><ChipTabs value={value} options={options} onChange={onChange}/></div>
    {compact && <label className="admin-filter-select"><span className="lab">{label}</span><select aria-label={label} value={value} onChange={e=>onChange(e.target.value as T)}>
      {options.map(o=><option key={o.value} value={o.value}>{o.label}{o.count!==undefined?` (${o.count})`:''}</option>)}
    </select></label>}
  </div>;
}

export function SearchField({ label, value, onChange, placeholder }: { label: string; value: string; onChange:(v:string)=>void; placeholder: string }) {
  return <label className="admin-search"><span className="sr-only">{label}</span><AdminIcon name="search"/><input type="search" aria-label={label} placeholder={placeholder} value={value} onChange={e=>onChange(e.target.value)}/></label>;
}

export function ListSummary({ count, total, noun }: { count:number; total:number; noun:string }) {
  return <p className="admin-list-summary" role="status">{count} of {total} {noun}</p>;
}

export function Identity({ name, icon, detail }: { name: string; icon?: IconName; detail?: ReactNode }) {
  return <div className="admin-identity">
    <span className="record-avatar" aria-hidden="true">{icon?<AdminIcon name={icon}/>:name.split(/\s+/).slice(0,2).map(w=>w[0]).join('').toUpperCase()}</span>
    <div className="record-name"><b>{name}</b>{detail!==undefined&&<span className="m record-detail">{detail}</span>}</div>
  </div>;
}
