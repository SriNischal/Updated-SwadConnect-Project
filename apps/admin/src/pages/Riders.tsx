import { CONNECTED } from '../services/connected';
import { useState } from 'react';
import { Badge, Empty, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { useAdmin } from '../store/useAdminStore';
import { statusTone } from '../store/selectors';
import type { RiderKyc } from '../types';
import { Table } from '../components/Table';
import { Filters, Identity, ListSummary, PageHeader, SearchField } from '../components/AdminUI';

export default function Riders() {
  const s = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<RiderKyc>('pending');
  const [query,setQuery]=useState('');
  const list=s.riders.filter(r=>r.kyc===tab&&(r.n+' '+r.veh).toLowerCase().includes(query.trim().toLowerCase()));
  const count = (v: RiderKyc) => s.riders.filter((r) => r.kyc === v).length;

  return (
    <>
      <PageHeader title="Riders" description="Review verification, rider availability and cash collection."/>
      <section className="card admin-list-panel">
        <div className="admin-list-toolbar">
        <Filters label="Rider status"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'pending', label: 'Documents to review', count: count('pending') },
            { value: 'verified', label: 'Active', count: count('verified') },
            { value: 'suspended', label: 'Suspended', count: count('suspended') },
          ]}
        />
        <SearchField label="Search riders" value={query} onChange={setQuery} placeholder="Search rider or vehicle"/>
        <ListSummary count={list.length} total={count(tab)} noun="riders in this status"/>
        </div>
        {list.length ? (
          <Table head={['Rider', 'Vehicle', 'Documents', 'Online', 'Deliveries', 'Cash held', '']}>
            {list.map((r) => (
              <tr key={r.id}>
                <td>
                  <Identity name={r.n} icon="riders"/>
                </td>
                <td>{r.veh}</td>
                <td>
                  <Badge tone={statusTone(r.kyc)}>{r.docs}</Badge>
                </td>
                <td>{r.on ? <Badge tone="ok">Online</Badge> : <Badge tone="mute">Offline</Badge>}</td>
                <td>{r.deliv}</td>
                <td>{inr(r.cash)}</td>
                <td>
                  <span className="seg admin-row-actions">
                    {r.kyc === 'pending' && (
                      <>
                        <button className="btn go sm" onClick={() => (!CONNECTED||window.confirm('Confirm that you completed offline rider document review.'))&&(s.verifyRider(r.id), toast(`${r.n} verified`))}>
                          Verify
                        </button>
                        <button className="btn bad sm" onClick={() => (s.suspendRider(r.id), toast('Done'))}>
                          Reject
                        </button>
                      </>
                    )}
                    {r.kyc === 'verified' && (
                      <>
                        {r.cash > 0 && (
                          <button className="btn alt sm" onClick={() => (s.collectCash(r.id), toast('Cash collected'))}>
                            Collect cash
                          </button>
                        )}
                        <button className="btn bad sm" onClick={() => (s.suspendRider(r.id), toast('Done'))}>
                          Suspend
                        </button>
                      </>
                    )}
                    {r.kyc === 'suspended' && (
                      <button className="btn go sm" onClick={() => (!CONNECTED||window.confirm('Confirm that you completed offline rider document review.'))&&(s.verifyRider(r.id), toast(`${r.n} verified`))}>
                        Reinstate
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>No matching records in this status.</Empty>
        )}
      </section>
    </>
  );
}
