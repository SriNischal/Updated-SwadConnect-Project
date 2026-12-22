import { useState } from 'react';
import { Faq, useToast } from '@swad/ui';
import { FAQ } from '../data/content';
import { useCustomer } from '../store/useCustomerStore';
import { Icon } from '../components/Icon';

const TOPICS = ['Missing or wrong item', 'Order delayed', 'Food quality', 'Payment or refund', 'Rider behaviour', 'Something else'];

export default function Help() {
  const orders = useCustomer((s) => s.orders);
  const toast = useToast();
  const [topic, setTopic] = useState(TOPICS[0]);
  const [orderId, setOrderId] = useState(orders[0] ? String(orders[0].id) : '');
  const [msg, setMsg] = useState('');

  return (
    <>
      <h1 style={{ fontFamily: 'var(--serif)', fontSize: '2.375rem', margin: '1.75rem 0 1rem' }}>Help & support</h1>
      <div className="split">
        <Faq groups={FAQ} />
        <section className="card" style={{ alignSelf: 'start' }}>
          <h2 style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
            <Icon name="chat" style={{ color: 'var(--acc)' }} /> Chat with us
          </h2>
          <div className="form" style={{ marginTop: '0.75rem' }}>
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
              <textarea id="h_m" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} placeholder="Tell us what happened. Photos can be added once uploads are connected." />
            </div>
          </div>
          <button
            className="btn"
            style={{ marginTop: '0.75rem' }}
            onClick={() => {
              if (!msg.trim()) return toast('Describe the problem');
              setMsg('');
              toast('Sent. Support usually replies within 5 minutes.');
            }}
          >
            Send to support
          </button>
          <p className="m">For a safety emergency, call 112.</p>
        </section>
      </div>
    </>
  );
}
