import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Icon } from './Icon';
import { Empty } from '@swad/ui';

/** Shared customer-only page and section structure. Shared operations UI remains untouched. */
export function PageHeading({title,subtitle,back,side}:{title:string;subtitle?:ReactNode;back?:{to:string;label:string};side?:ReactNode}) {
  return <header className="page-heading">
    {back&&<Link to={back.to} className="back-link"><Icon name="arrowL"/>{back.label}</Link>}
    <div className="page-heading-main"><div><h1 className="page-title">{title}</h1>{subtitle&&<p className="page-subtitle">{subtitle}</p>}</div>{side&&<div className="page-heading-side">{side}</div>}</div>
  </header>;
}

export function SectionHeading({title,icon,actions,description}:{title:string;icon?:string;actions?:ReactNode;description?:ReactNode}) {
  return <div className="section-heading"><div className="section-heading-label">
    {icon&&<span className="section-icon"><Icon name={icon}/></span>}
    <div><h2>{title}</h2>{description&&<p className="m">{description}</p>}</div></div>
    {actions&&<div className="section-heading-actions">{actions}</div>}
  </div>;
}

export function CustomerEmpty({icon,title,description,action}:{icon:string;title:string;description?:ReactNode;action?:ReactNode}) {
  return <Empty><div className="customer-empty"><span className="empty-icon"><Icon name={icon}/></span><h2>{title}</h2>{description&&<p className="m">{description}</p>}{action}</div></Empty>;
}
