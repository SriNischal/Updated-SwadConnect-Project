import { useState } from 'react';
import { Badge, Faq, Modal, useToast } from '@swad/ui';
import { FAQ } from '../data/constants';
import { usePartner } from '../store/usePartnerStore';
import { PageHead } from '../components/SimpleList';

const TOPICS = ['Order issue', 'Payout issue', 'Menu issue', 'Account or approval'];

export default function Help() {
  const s = usePartner();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [msg, setMsg] = useState('');

  return (
    <>
      <PageHead
        title="Help"
        action={
          <button className="btn" onClick={() => setOpen(true)}>
            Contact support
          </button>
        }
      />
      <Faq groups={FAQ} />
      {s.tickets.length > 0 && (
        <div className="card">
          <h2>Your tickets</h2>
          {s.tickets
            .slice()
            .reverse()
            .map((t) => (
              <div className="dish" key={t.id}>
                <div className="g">
                  <b>{t.s}</b>
                  <div className="m">{t.m}</div>
                </div>
                <Badge>Open</Badge>
              </div>
            ))}
        </div>
      )}
      {open && (
        <Modal
          title="Contact support"
          onClose={() => setOpen(false)}
          actions={
            <button
              className="btn"
              onClick={() => {
                if (!msg.trim()) return toast('Describe the problem');
                s.addTicket(topic, msg.trim());
                setOpen(false);
                setMsg('');
                toast('Support ticket sent');
              }}
            >
              Send
            </button>
          }
        >
          <div className="form">
            <div className="f">
              <label className="lab" htmlFor="t_s">
                Topic
              </label>
              <select id="t_s" value={topic} onChange={(e) => setTopic(e.target.value)}>
                {TOPICS.map((t) => (
                  <option key={t}>{t}</option>
                ))}
              </select>
            </div>
            <div className="f">
              <label className="lab" htmlFor="t_m">
                Message
              </label>
              <textarea id="t_m" rows={3} value={msg} onChange={(e) => setMsg(e.target.value)} />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
