import { useState } from 'react';
import { Faq } from '@swad/ui';
import { FAQ } from '../data/content';
import { useCustomer } from '../store/useCustomerStore';
import { Icon } from '../components/Icon';

const TOPICS = ['Missing or wrong item', 'Order delayed', 'Food quality', 'Payment or refund', 'Rider behaviour', 'Something else'];

export default function Help() {
  const orders = useCustomer((s) => s.orders);
  const [query,setQuery]=useState('');
  const [status,setStatus]=useState<'error'|'saved'|null>(null);
  const filtered:typeof FAQ=FAQ.map(([group,items])=>[group,items.filter(([q,a])=>(group+' '+q+' '+a).toLowerCase().includes(query.trim().toLowerCase()))]).filter(([,items])=>items.length) as typeof FAQ;
  const [topic, setTopic] = useState(TOPICS[0]);
  const [orderId, setOrderId] = useState(orders[0] ? String(orders[0].id) : '');
  const [msg, setMsg] = useState('');

  return (
    <div className="help-page">
      <h1 className="page-title">Help &amp; support</h1>
      <p className="m page-subtitle">Find answers or prepare a support request.</p>
      <div className="split">
        <div><section className="card"><label className="lab" htmlFor="faq-search">Search frequently asked questions</label><input id="faq-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Delivery, refunds, payments…"/></section>{filtered.length?<Faq groups={filtered}/>:<p className="empty">No answers match your search.</p>}</div>
        <section className="card" style={{ alignSelf: 'start' }}>
          <h2 style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Icon name="chat" style={{ color: 'var(--acc)' }} /> Chat with us
          </h2>
          <form className="form support-form" onSubmit={e=>{e.preventDefault();setStatus(msg.trim()?'saved':'error');}}>
            <div className="f">
              <label className="lab" htmlFor="h_o">
                Order
              </label>
              <select id="h_o" value={orderId} onChange={(e) => setOrderId(e.target.value)}>
                <option value="">Not about an order</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    #{o.id} · {o.restaurantName}
                  </option>
                ))}
              </select>
            </div>
            <div className="f">
              <label className="lab" htmlFor="h_t">
                Topic
              </label>
              <select id="h_t" value={topic} onChange={(e) => setTopic(e.target.value)}>
                {TOPICS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="f">
              <label className="lab" htmlFor="h_m">
                Message
              </label>
              <textarea id="h_m" rows={4} value={msg} onChange={(e) => {setMsg(e.target.value);setStatus(null);}} placeholder="Tell us what happened. Photos can be added once uploads are connected." />
            </div>
            {status==='error'&&<p className="f field-error" role="alert">Describe the problem before continuing.</p>}
            {status==='saved'&&<p className="f support-status" role="status">Your request is ready for review. This demo is not connected to a support service; no message was sent.</p>}
            <button className="btn f" type="submit">Prepare support request</button>
          </form>
          <p className="m">For a safety emergency, call 112.</p>
        </section>
      </div>
    </div>
  );
}
