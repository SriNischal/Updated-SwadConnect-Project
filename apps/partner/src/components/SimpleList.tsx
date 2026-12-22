import type { ReactNode } from 'react';
import { PartnerIcon, type PartnerIconName } from './PartnerIcon';
import { PartnerHeading } from './PartnerUI';

/** Reusable record card for promotions, ad campaigns and team members. */
export function ListCard({ children, actions, icon = 'tag' }: { children: ReactNode; actions: ReactNode; icon?: PartnerIconName }) {
  return <article className="card partner-list-card">
    <div className="partner-record-info"><span className="partner-section-icon"><PartnerIcon name={icon}/></span><div>{children}</div></div>
    <div className="partner-record-actions">{actions}</div>
  </article>;
}

export function PageHead({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <PartnerHeading title={title} description={description}>{action}</PartnerHeading>;
}
