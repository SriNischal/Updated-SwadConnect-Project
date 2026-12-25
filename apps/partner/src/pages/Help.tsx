import {CONNECTED,connected} from '../services/connected';
import {PartnerSupport} from './PartnerOperations';
import { useState } from 'react';
import { Badge,Empty,Faq,Modal,useToast } from '@swad/ui';
import { FAQ } from '../data/constants';
import type { FaqGroup } from '@swad/shared';
import { usePartner } from '../store/usePartnerStore';
import { PageHead } from '../components/SimpleList';
import { PartnerSearch,PartnerSection } from '../components/PartnerUI';
import { PartnerIcon } from '../components/PartnerIcon';
const TOPICS=['Order issue','Payout issue','Menu issue','Account or approval'];
export default function Help(){
  const s=usePartner();const toast=useToast();const [open,setOpen]=useState(false);const [topic,setTopic]=useState(TOPICS[0]);const [msg,setMsg]=useState('');const [error,setError]=useState('');const [query,setQuery]=useState('');
  const q=query.trim().toLowerCase();const groups:FaqGroup[]=FAQ.map(([title,items]):FaqGroup=>[title,items.filter(([question,answer])=>[title,question,answer].join(' ').toLowerCase().includes(q))]).filter(([,items])=>items.length);
  if(CONNECTED)return <><PageHead title="Help" description="Get support for the selected restaurant."/><PartnerSupport key={connected.selectedRestaurant}/><section className="card partner-panel"><PartnerSection title="Frequently asked questions" icon="help"/><PartnerSearch label="Search help" value={query} onChange={setQuery} placeholder="Search questions"/><Faq groups={groups}/></section></>;
  return <>
    <PageHead title="Help" description="Find answers to common questions or contact restaurant support." action={<button className="btn" onClick={()=>{setOpen(true);setError('');}}><PartnerIcon name="help"/> Contact support</button>}/>
    <div className="partner-two-column partner-help">
      <div className="partner-faq"><section className="card partner-panel"><PartnerSection title="Frequently asked questions" icon="help"/><PartnerSearch label="Search help" value={query} onChange={setQuery} placeholder="Search questions or topics"/></section>{groups.length?<Faq groups={groups}/>:<Empty>No matching questions.</Empty>}</div>
      <section className="card partner-panel"><PartnerSection title="Your tickets" icon="document" actions={<Badge tone="mute">{s.tickets.filter(t=>t.status!=='resolved').length} open</Badge>}/>
        {s.tickets.length?<div className="partner-ticket-list">{s.tickets.slice().reverse().map(t=><article className="partner-ticket" key={t.id}><div><b>{t.s}</b><Badge tone={t.status==='resolved'?'ok':'warn'}>{t.status==='resolved'?'Resolved':'Open'}</Badge></div><p>{t.m}</p>{t.reply&&<p className="m">Support: {t.reply}</p>}</article>)}</div>:<Empty>No support tickets yet.</Empty>}
        <p className="m partner-footnote">Tickets are stored locally in this demo.</p>
      </section>
    </div>
    {open&&<Modal title="Contact support" onClose={()=>setOpen(false)} actions={<button className="btn" onClick={()=>{if(!msg.trim()){setError('Describe the problem');return;}s.addTicket(topic,msg.trim());setOpen(false);setMsg('');toast('Support ticket sent');}}>Send</button>}>
      <div className="form"><div className="f"><label className="lab" htmlFor="t_s">Topic</label><select id="t_s" value={topic} onChange={e=>setTopic(e.target.value)}>{TOPICS.map(t=><option key={t}>{t}</option>)}</select></div>
        <div className="f"><label className="lab" htmlFor="t_m">Message</label><textarea id="t_m" rows={4} placeholder="Include an order number if relevant" value={msg} aria-invalid={!!error} aria-describedby={error?'support-error':undefined} onChange={e=>{setMsg(e.target.value);setError('');}}/>{error&&<p className="partner-field-error" id="support-error" role="alert">{error}</p>}</div>
      </div>
    </Modal>}
  </>;
}
