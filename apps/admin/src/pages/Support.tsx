import {CONNECTED,connected} from '../services/connected';
import type {Ticket} from '../types';
import {useServerPage,ServerPageControls} from '@swad/ui';
import { useState } from 'react';
import { Badge, Empty, Modal, useToast } from '@swad/ui';
import { ago } from '@swad/shared';
import { useAdmin } from '../store/useAdminStore';
import { AdminIcon } from '../components/AdminIcon';
import { Filters, ListSummary, PageHeader, SearchField } from '../components/AdminUI';

export default function Support() {
  const s = useAdmin();
  const toast = useToast();
  const [tab, setTab] = useState<'open' | 'resolved'>('open');
  const [replyId, setReplyId] = useState<number | null>(null);
  const [text, setText] = useState('');
  const [replyError,setReplyError]=useState('');
  const [query,setQuery]=useState('');
  const remote=useServerPage<Ticket>(connected,"/admin/tickets/page",{status:tab,q:query.trim()||undefined});
  const list=CONNECTED?remote.items:s.tickets.filter(t=>t.st===tab&&[t.name,t.who,t.msg,t.reply??''].join(' ').toLowerCase().includes(query.trim().toLowerCase()));
  const replying=list.find(t=>t.id===replyId);

  const send = () => {
    if (!text.trim() || replyId === null) {setReplyError('Write a reply');return;}
    s.replyTicket(replyId, text.trim());
    setReplyId(null);
    setText('');
    setReplyError('');
    toast('Reply sent');
  };

  return (
    <>
      <PageHeader title="Support" description="Respond to restaurant, rider and customer support requests."/>
      <section className="card admin-list-panel">
        <div className="admin-list-toolbar">
        <Filters label="Ticket status"
          value={tab}
          onChange={setTab}
          options={[
            { value: 'open', label: 'Open', count: CONNECTED?(remote.counts.open??0):s.tickets.filter((t) => t.st === 'open').length },
            { value: 'resolved', label: 'Resolved', count: CONNECTED?(remote.counts.resolved??0):s.tickets.filter((t) => t.st === 'resolved').length },
          ]}
        />
        <SearchField label="Search tickets" value={query} onChange={setQuery} placeholder="Name, message or requester"/>
        {!CONNECTED&&<ListSummary count={list.length} total={s.tickets.filter(t=>t.st===tab).length} noun="tickets in this status"/>}
        </div>
        {list.length ? <div className="ticket-grid">
          {list.map(t=><article className="admin-ticket" key={t.id}>
            <div className="ticket-top"><div className="ticket-requester"><span className="record-avatar"><AdminIcon name={t.who==='Restaurant'?'restaurants':t.who==='Rider'?'riders':'customers'}/></span><div><b>{t.name}</b><div className="m">{t.who} · {ago(t.at)}</div></div></div><Badge tone={t.st==='open'?'warn':'ok'}>{t.st==='open'?'Open':'Resolved'}</Badge></div>
            <h3 className="ticket-message">{t.msg}</h3>
            {t.reply&&<div className="ticket-reply"><span className="lab">Admin reply</span><p>{t.reply}</p></div>}
            {t.st==='open'&&<div className="seg admin-row-actions ticket-actions">
              <button className="btn alt sm" onClick={()=>{setReplyId(t.id);setText('');setReplyError('');}}><AdminIcon name="reply"/> Reply</button>
              <button className="btn go sm" onClick={()=>{s.resolveTicket(t.id);toast('Resolved');}}><AdminIcon name="check"/> Resolve</button>
            </div>}
          </article>)}
        </div>:<Empty>{remote.controls.loading?"Loading tickets…":"No matching tickets."}</Empty>}
        <ServerPageControls page={remote.controls} count={list.length} noun="tickets"/>
      </section>
      {replyId !== null && (
        <Modal
          title="Reply to ticket"
          closeLabel="Close"
          onClose={() => {setReplyError('');setReplyId(null);}}
          actions={
            <button className="btn" onClick={send}>
              Send reply
            </button>
          }
        >
          {replying&&<div className="ticket-context"><b>{replying.name}</b><p>{replying.msg}</p></div>}
          <label className="lab" htmlFor="ticket-reply">Your reply</label>
          <textarea id="ticket-reply" rows={4} placeholder="Write your reply" value={text} aria-invalid={!!replyError} aria-describedby={replyError?'ticket-reply-error':undefined} onChange={(e)=>{setText(e.target.value);setReplyError('');}} />
          {replyError&&<p className="admin-field-error" id="ticket-reply-error" role="alert">{replyError}</p>}
        </Modal>
      )}
    </>
  );
}
