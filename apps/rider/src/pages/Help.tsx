import {RiderSupport,RiderSafety} from './RiderOperations';
import { CONNECTED, connected } from '../services/connected';
import { useState } from 'react';
import { Badge, Empty, Faq, Modal, useToast } from '@swad/ui';
import type { FaqGroup } from '@swad/shared';
import { FAQ } from '../data/constants';
import { useRider } from '../store/useRiderStore';
import { RiderHeading, RiderSearch, RiderSection } from '../components/RiderUI';
import { RiderIcon } from '../components/RiderIcon';

const TOPICS=['Order issue','Payment issue','Documents','Safety'];

export default function Help() {
  const s=useRider();
  const toast=useToast();
  const [open,setOpen]=useState(false);
  const [topic,setTopic]=useState(TOPICS[0]);
  const [msg,setMsg]=useState('');
  const [error,setError]=useState('');
  const [query,setQuery]=useState('');
  const q=query.trim().toLowerCase();
  const groups:FaqGroup[]=FAQ.map(([title,items]):FaqGroup=>[title,items.filter(([question,answer])=>[title,question,answer].join(' ').toLowerCase().includes(q))]).filter(([,items])=>items.length>0);
  const close=()=>{setOpen(false);setError('');};

  if(CONNECTED)return <><RiderHeading title="Help" description="Order-linked rider support and safety assistance."/><RiderSafety/><RiderSupport/><div className="card rider-panel"><RiderSection title="Frequently asked questions" icon="help"/><RiderSearch label="Search help" value={query} onChange={setQuery} placeholder="Search help"/><Faq groups={groups}/></div></>;
  return <>
    <RiderHeading title="Help" description="Find answers to common questions or contact support.">
      <button className="btn" onClick={()=>{setError('');setOpen(true);}}><RiderIcon name="help"/> Contact support</button>
    </RiderHeading>
    <section className="card rider-panel rider-emergency">
      <RiderSection title="Emergency" description="If you or someone nearby is in danger or hurt." icon="alert" actions={<a className="btn bad" href="tel:112"><RiderIcon name="phone"/> Call 112</a>}/>
    </section>
    <div className="rider-help-grid">
      <section className="rider-faq">
        <div className="card rider-panel faq-search-panel"><RiderSection title="Frequently asked questions" icon="help"/>
          <RiderSearch label="Search help" value={query} onChange={setQuery} placeholder="Search questions or topics"/>
        </div>
        {groups.length?<Faq groups={groups}/>:<Empty>No matching questions.</Empty>}
      </section>
      <section className="card rider-panel">
        <RiderSection title="Your tickets" icon="help" actions={<Badge tone="mute">{s.tickets.filter(t=>t.status!=='resolved').length} open</Badge>}/>
        {s.tickets.length?<div className="rider-ticket-list">
          {s.tickets.slice().reverse().map(t=><article className="rider-ticket" key={t.id}><div><b>{t.s}</b><Badge tone={t.status==='resolved'?'ok':'warn'}>{t.status==='resolved'?'Resolved':'Open'}</Badge></div><p>{t.m}</p>{t.reply&&<p className="m">Support: {t.reply}</p>}</article>)}
        </div>:<Empty>No support tickets yet.</Empty>}
        <p className="m rider-footnote">{CONNECTED?"Tickets are shared with the admin console.":"Tickets are stored locally in this demo."}</p>
      </section>
    </div>
    {open&&<Modal title="Contact support" onClose={close} actions={<button className="btn" onClick={()=>{
      if(!msg.trim()){setError('Describe the problem');return;}
      s.addTicket(topic,msg.trim());close();setMsg('');toast('Support ticket sent');
    }}>Send</button>}>
      <div className="form rider-help-form">
        <div className="f"><label className="lab" htmlFor="t_s">Topic</label><select id="t_s" value={topic} onChange={e=>setTopic(e.target.value)}>{TOPICS.map(t=><option key={t}>{t}</option>)}</select></div>
        <div className="f"><label className="lab" htmlFor="t_m">Message</label><textarea id="t_m" rows={4} placeholder="Include the order number if it is about a delivery" value={msg} aria-invalid={!!error} aria-describedby={error?'rider-message-error':undefined} onChange={e=>{setMsg(e.target.value);setError('');}}/>
          {error&&<p className="rider-field-error" role="alert" id="rider-message-error">{error}</p>}
        </div>
      </div>
    </Modal>}
  </>;
}
