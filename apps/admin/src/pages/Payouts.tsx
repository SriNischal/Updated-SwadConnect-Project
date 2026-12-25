import {SettlementPanel} from './AdminOperations';
import { Link } from 'react-router-dom';
import { CONNECTED } from '../services/connected';
import { Badge, Empty, useToast } from '@swad/ui';
import { inr, sum } from '@swad/shared';
import { useAdmin } from '../store/useAdminStore';
import { Table } from '../components/Table';
import { Identity, Metric, PageHeader } from '../components/AdminUI';

interface PayoutRow {
  key: string;
  name: string;
  type: 'Restaurant' | 'Rider';
  gross: number;
  commission: number;
  gst: number;
  net: number;
  count: number;
}

export default function Payouts() {return CONNECTED?<><PageHeader title="Payouts" description="Review delivered-order settlements and record verified external transfers."/><SettlementPanel/></>:<DemoPayouts/>;}
function DemoPayouts() {
  const s = useAdmin();
  const toast = useToast();
  const delivered = s.orders.filter((o) => o.st === 'delivered');

  const restRows: PayoutRow[] = s.rests
    .filter((r) => r.status === 'approved')
    .map((r) => {
      const O = delivered.filter((o) => o.rest === r.id);
      const gross = sum(O, (o) => o.sub);
      const commission = (gross * r.comm) / 100;
      const gst = (commission * s.set.gst) / 100;
      return { key: `r${r.id}`, name: r.n, type: 'Restaurant', gross, commission, gst, net: gross - commission - gst, count: O.length };
    });

  // Demo distance: real rider pay will come from delivery records on the backend.
  const riderRows: PayoutRow[] = s.riders
    .filter((r) => r.kyc === 'verified')
    .map((r) => {
      const O = delivered.filter((o) => o.rider === r.id);
      const net = sum(O, (o) => s.set.base + Math.max(0, o.id % 5) * s.set.perkm);
      return { key: `d${r.id}`, name: r.n, type: 'Rider', gross: net, commission: 0, gst: 0, net, count: O.length };
    });

  const rows = CONNECTED?(s.settlementRows??[]):[...restRows, ...riderRows].filter((x) => x.count);
  const restaurantRecords=CONNECTED?rows.filter(x=>x.type==='Restaurant'):restRows;
  const due = sum(
    rows.filter((x) => !s.paid[x.key]),
    (x) => x.net,
  );

  return (
    <>
      <PageHeader title="Payouts" description="Review settlement amounts and mark completed payments."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/payments">Payment monitoring</Link><Link className="btn alt sm" to="/tools/settlements">Payout batches</Link></div>
      <section className="admin-metrics payout-metrics" aria-label="Payout summary">
        <Metric label="Outstanding settlements" value={inr(due)} hint="Restaurants and riders" icon="payouts" tone="accent"/>
        <Metric label="Commission" value={inr(sum(restaurantRecords, (x) => x.commission))} icon="percent"/>
        <Metric label="GST on commission" value={inr(sum(restaurantRecords, (x) => x.gst))} hint={`At ${s.set.gst}%`} icon="money"/>
      </section>
      <section className="card admin-list-panel">
        <div className="admin-section-heading"><div><h2>Settlement records</h2><p className="m">{rows.filter(x=>!s.paid[x.key]).length} unpaid · {rows.filter(x=>s.paid[x.key]).length} paid</p></div></div>
        {rows.length?<Table head={['Payee', 'Type', 'Orders', 'Gross', 'Commission', 'GST', 'Net payout', '']}>
          {rows.map((x) => (
            <tr key={x.key}>
              <td>
                <Identity name={x.name} icon={x.type==='Restaurant'?'restaurants':'riders'}/>
              </td>
              <td>{x.type}</td>
              <td>{x.count}</td>
              <td>{inr(x.gross)}</td>
              <td>{inr(x.commission)}</td>
              <td>{inr(x.gst)}</td>
              <td>
                <b>{inr(x.net)}</b>
              </td>
              <td>
                {s.paid[x.key] ? (
                  <Badge tone="ok">Paid</Badge>
                ) : (
                  <button className="btn sm" onClick={() => {if(CONNECTED){const ref=window.prompt("Enter external payment reference after confirming funds were transferred. This does not move money.");if(ref?.trim())s.markPaid(x.key,ref.trim());}else{s.markPaid(x.key,x.name);toast('Marked paid');}}}>
                    {CONNECTED?"Record external payment":"Mark paid"}
                  </button>
                )}
              </td>
            </tr>
          ))}
        </Table>:<Empty>No settlements available.</Empty>}
        <p className="m admin-footnote">{CONNECTED?"Amounts use the stored order terms. Record external transfers only after payment; this screen does not transfer funds.":"Rider figures use the sample rate card in Settings."}</p>
      </section>
    </>
  );
}
