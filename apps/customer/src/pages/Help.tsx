import { CONNECTED, connected } from '../services/connected';
import { useState } from 'react';
import { Faq } from '@swad/ui';
import { FAQ } from '../data/content';
import { useCustomer } from '../store/useCustomerStore';
import { Icon } from '../components/Icon';
import { PageHeading, SectionHeading, CustomerEmpty } from '../components/CustomerUI';
import {CustomerSupport} from './CustomerOperations';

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
      <PageHeading title="Help & support" subtitle="Find answers, contact support and track your tickets." back={{to:"/account",label:"Back to account"}}/>
      <div className="split">
        <div><section className="card help-discovery"><SectionHeading title="Find an answer" icon="help"/><label className="lab" htmlFor="faq-search">Search frequently asked questions</label><div className="menu-search"><Icon name="search"/><input id="faq-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Delivery, refunds, payments…"/>{query&&<button className="search-reset" aria-label="Clear FAQ search" onClick={()=>setQuery("")}><Icon name="x"/></button>}</div></section>{filtered.length?<Faq groups={filtered}/>:<CustomerEmpty icon="search" title="No matching answers" action={<button className="btn alt" onClick={()=>setQuery("")}>Clear FAQ search</button>}/>}</div>
        {CONNECTED?<CustomerSupport/>:<section className="card" style={{ alignSelf: 'start' }}>
          <SectionHeading title="Prepare a request" icon="chat" description="Describe an order or account issue."/>
          <form className="form support-form" onSubmit={async e=>{e.preventDefault();if(!msg.trim()){setStatus('error');return;}if(CONNECTED){try{await connected.command('createTicket',[orderId?Number(orderId):null,topic,msg]);setStatus('saved');setMsg('');}catch{}return;}setStatus('saved');}}>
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
            {status==='saved'&&<p className="f support-status" role="status">{CONNECTED?'Your support ticket was submitted to the admin console.':'Your request is ready for review. This demo is not connected to a support service; no message was sent.'}</p>}
            <button className="btn f" type="submit">{CONNECTED?'Submit support request':'Prepare support request'}</button>
          </form>
          <p className="m">For a safety emergency, call 112.</p>
        </section>}
      </div>
    </div>
  );
}
