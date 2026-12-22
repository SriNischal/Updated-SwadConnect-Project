import { useState } from 'react';
import { Badge, Empty } from '@swad/ui';
import { inr } from '@swad/shared';
import { useAdmin } from '../store/useAdminStore';
import { Table } from '../components/Table';
import { Filters, Identity, ListSummary, PageHeader, SearchField } from '../components/AdminUI';

export default function Customers() {
  const s = useAdmin();
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState<'all'|'active'|'blocked'>('all');
  const active=s.custs.filter(c=>!c.blocked).length;
  const list=s.custs.filter(c=>c.n.toLowerCase().includes(query.trim().toLowerCase())&&(status==='all'||(status==='blocked'?c.blocked:!c.blocked)));
  return <>
    <PageHeader title="Customers" description="Review customer activity and manage account access."/>
    <section className="card admin-list-panel">
      <div className="admin-list-toolbar">
        <Filters label="Customer status" value={status} onChange={setStatus} options={[{value:'all',label:'All',count:s.custs.length},{value:'active',label:'Active',count:active},{value:'blocked',label:'Blocked',count:s.custs.length-active}]}/>
        <SearchField label="Search customers" value={query} onChange={setQuery} placeholder="Search by customer name"/>
        <ListSummary count={list.length} total={s.custs.length} noun="customers"/>
      </div>
      {list.length?<Table compact head={['Customer', 'Orders', 'Total spent', 'Status', '']}>
        {list.map(c=><tr key={c.id}>
          <td><Identity name={c.n}/></td><td>{c.orders}</td><td>{inr(c.spend)}</td>
          <td>{c.blocked?<Badge tone="bad">Blocked</Badge>:<Badge tone="ok">Active</Badge>}</td>
          <td><button className={`btn ${c.blocked?'go':'bad'} sm`} aria-label={`${c.blocked?'Unblock':'Block'} ${c.n}`} onClick={()=>s.toggleBlockCustomer(c.id)}>{c.blocked?'Unblock':'Block'}</button></td>
        </tr>)}
      </Table>:<Empty>No matching customers.</Empty>}
    </section>
  </>;
}
