import {RestaurantDocumentReview} from '../components/RestaurantDocumentReview';
import type { Restaurant } from '../types';
import {useServerPage,ServerPageControls} from '@swad/ui';
import { CONNECTED,connected } from '../services/connected';
import { useState } from 'react';
import { Badge, Empty, useToast } from '@swad/ui';
import { useAdmin } from '../store/useAdminStore';
import type { RestaurantStatus } from '../types';
import { Table } from '../components/Table';
import { Filters, Identity, ListSummary, PageHeader, SearchField } from '../components/AdminUI';

export default function Restaurants() {
  const s = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<RestaurantStatus>('pending');
  const [query,setQuery]=useState('');
  const [review,setReview]=useState<number|null>(null);
  const remote=useServerPage<Restaurant>(connected,"/admin/restaurants/page",{status:tab,q:query.trim()||undefined});
  const list=CONNECTED?remote.items:s.rests.filter(r=>r.status===tab&&(r.n+' '+r.area).toLowerCase().includes(query.trim().toLowerCase()));
  const count = (v: RestaurantStatus) => CONNECTED?(remote.counts[v]??0):s.rests.filter((r) => r.status === v).length;

  return (
    <>
      <PageHeader title="Restaurants" description="Review restaurant onboarding, approval and commission."/>
      <section className="card admin-list-panel">
        <div className="admin-list-toolbar">
        <Filters label="Restaurant status"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'pending', label: 'Pending approval', count: count('pending') },
            { value: 'approved', label: 'Approved', count: count('approved') },
            { value: 'suspended', label: 'Suspended', count: count('suspended') },
          ]}
        />
        <SearchField label="Search restaurants" value={query} onChange={setQuery} placeholder="Search restaurant or area"/>
        {!CONNECTED&&<ListSummary count={list.length} total={count(tab)} noun="restaurants in this status"/>}
        </div>
        {list.length ? (
          <Table head={['Restaurant', 'Area', 'FSSAI', 'Rating', 'Commission %', '']}>
            {list.map((r) => (
              <tr key={r.id}>
                <td>
                  <Identity name={r.n} icon="restaurants"/>
                </td>
                <td>{r.area}</td>
                <td>{r.fssai ? <Badge tone="ok">Checked</Badge> : <Badge>Review required</Badge>}{CONNECTED&&r.licenseNumber&&<div className="m">{r.licenseNumber}</div>}{CONNECTED&&!r.fssai&&r.licenseNumber&&<button className="btn alt sm" onClick={()=>{if(window.confirm('Confirm you reviewed the restaurant licence offline.'))void connected.command('verifyRestaurantDocuments',[r.id]).then(()=>{remote.controls.retry();toast('Review recorded');}).catch(e=>toast(e instanceof Error?e.message:'Review failed'));}}>Mark reviewed</button>}{CONNECTED&&<button className="btn alt sm" onClick={()=>setReview(r.id)}>Review documents</button>}</td>
                <td>{r.rating}</td>
                <td>
                  <input
                    key={`${r.id}-${r.comm}`}
                    type="number"
                    min={0}
                    max={40}
                    defaultValue={r.comm}
                    aria-label={`Commission percent for ${r.n}`}
                    onBlur={(e) => {
                      if (+e.target.value === r.comm) return;
                      s.setCommission(r.id, +e.target.value);
                      toast('Commission updated');
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                  />
                </td>
                <td>
                  <span className="seg admin-row-actions">
                    {r.status === 'pending' && (
                      <>
                        <button
                          className="btn go sm"
                          disabled={!r.fssai}
                          title={r.fssai ? undefined : 'FSSAI details missing'}
                          onClick={() => {
                            if(CONNECTED)void connected.command('approveRestaurant',[r.id]).then(()=>{remote.controls.retry();toast(`${r.n} approved`);}).catch(e=>toast(e instanceof Error?e.message:'Approval failed'));else{s.approveRestaurant(r.id);toast(`${r.n} approved`);}
                          }}
                        >
                          Approve
                        </button>
                        <button className="btn bad sm" onClick={() => (s.suspendRestaurant(r.id), toast('Done'))}>
                          Reject
                        </button>
                      </>
                    )}
                    {r.status === 'approved' && (
                      <button className="btn bad sm" onClick={() => (s.suspendRestaurant(r.id), toast('Done'))}>
                        Suspend
                      </button>
                    )}
                    {r.status === 'suspended' && (
                      <button className="btn go sm" onClick={() => (s.approveRestaurant(r.id), toast(`${r.n} approved`))}>
                        Reinstate
                      </button>
                    )}
                  </span>
                </td>
              </tr>
            ))}
          </Table>
        ) : (
          <Empty>{remote.controls.loading?"Loading records…":"No matching records in this status."}</Empty>
        )}
        <ServerPageControls page={remote.controls} count={list.length} noun="restaurants"/>
      </section>
      {review!==null&&<RestaurantDocumentReview key={review} id={review} onClose={()=>setReview(null)} onReviewed={()=>remote.controls.retry()}/>}
    </>
  );
}
