import { Empty, StatCard } from '@swad/ui';
import { GST_ON_COMMISSION, inr, longDate, nextWeeklyPayout, restaurantSettlement, sum } from '@swad/shared';
import { usePartner } from '../store/usePartnerStore';

export default function Payouts() {
  const s = usePartner();
  const rows = s.orders
    .filter((o) => o.st === 'delivered')
    .reverse()
    .map((o) => ({ o, ...restaurantSettlement(o.sub, s.commission) }));
  const sales = sum(rows, (x) => x.o.sub);

  return (
    <>
      <h1>Payouts</h1>
      <div className="grid4">
        <StatCard label="Next payout" value={inr(sum(rows, (x) => x.net))} hint={`Expected ${longDate(nextWeeklyPayout())}`} />
        <StatCard label="Gross sales" value={inr(sales)} hint={`${rows.length} delivered orders`} />
        <StatCard label={`Commission (${s.commission}%)`} value={inr(sum(rows, (x) => x.commission))} hint="Charged by SwadConnect" />
        <StatCard label="GST on commission" value={inr(sum(rows, (x) => x.gst))} hint={`At ${GST_ON_COMMISSION}%`} />
      </div>
      <div className="card">
        {rows.length ? (
          <div className="tw">
            <table>
              <thead>
                <tr>
                  <th>Order</th>
                  <th>Customer</th>
                  <th>Order value</th>
                  <th>Commission</th>
                  <th>GST</th>
                  <th>You receive</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((x) => (
                  <tr key={x.o.id}>
                    <td>#{x.o.id}</td>
                    <td>{x.o.cust}</td>
                    <td>{inr(x.o.sub)}</td>
                    <td>{inr(x.commission)}</td>
                    <td>{inr(x.gst)}</td>
                    <td>
                      <b>{inr(x.net)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty>No delivered orders yet. Delivered orders appear here with their commission breakdown.</Empty>
        )}
      </div>
    </>
  );
}
