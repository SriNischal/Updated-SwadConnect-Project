import { useState } from 'react';
import { ChipTabs, Empty } from '@swad/ui';
import { DAY } from '@swad/shared';
import { ORDER_TABS, type OrderTab } from '../data/constants';
import { usePartner } from '../store/usePartnerStore';
import { OrderRow } from '../components/OrderRow';
import { DemoControls } from '../components/DemoControls';

type DateFilter = 'all' | 'today' | 'week';

export default function Orders() {
  const s = usePartner();
  const [tab, setTab] = useState<OrderTab>('new');
  const [cust, setCust] = useState('');
  const [date, setDate] = useState<DateFilter>('all');

  const inTab = (k: OrderTab, st: string) => k === 'all' || ORDER_TABS.find((x) => x[0] === k)![2].includes(st as never);
  const inRange = (at: number) => date === 'all' || Date.now() - at < (date === 'today' ? DAY : 7 * DAY);
  const list = s.orders
    .filter((o) => inTab(tab, o.st) && (!cust || o.cust === cust) && inRange(o.at))
    .slice()
    .reverse();
  const customers = [...new Set(s.orders.map((o) => o.cust))];

  return (
    <>
      <h1>Orders</h1>
      <div className="card" style={{ padding: '0.875rem' }}>
        <ChipTabs
          value={tab}
          onChange={setTab}
          style={{ marginBottom: 0 }}
          options={ORDER_TABS.map(([k, l]) => ({ value: k, label: l, count: s.orders.filter((o) => inTab(k, o.st)).length }))}
        />
        <div className="filters">
          <span className="lab">Customer</span>
          <select aria-label="Customer" value={cust} onChange={(e) => setCust(e.target.value)}>
            <option value="">All customers</option>
            {customers.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <span className="lab">Date</span>
          <select aria-label="Date" value={date} onChange={(e) => setDate(e.target.value as DateFilter)}>
            <option value="all">All time</option>
            <option value="today">Today</option>
            <option value="week">Last 7 days</option>
          </select>
          <span className="m r">{list.length} orders</span>
        </div>
      </div>
      {list.length ? list.map((o) => <OrderRow key={o.id} o={o} />) : <Empty style={{ padding: '3.75rem' }}>No orders in this view.</Empty>}
      <DemoControls />
    </>
  );
}
