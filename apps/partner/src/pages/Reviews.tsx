import { useState } from 'react';
import { Empty, Modal, useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';

export default function Reviews() {
  const s = usePartner();
  const toast = useToast();
  const [replyTo, setReplyTo] = useState<number | null>(null);
  const [text, setText] = useState('');
  const R = s.reviews;
  const count = (n: number) => R.filter((r) => r.r === n).length;
  const avg = R.length ? (R.reduce((a, r) => a + r.r, 0) / R.length).toFixed(1) : '—';

  return (
    <>
      <h1>Reviews</h1>
      <div className="card" style={{ display: 'flex', gap: '1.875rem', flexWrap: 'wrap', alignItems: 'center' }}>
        <div>
          <div className="big">{avg}</div>
          <span className="lab">{R.length} reviews</span>
        </div>
        <div className="hbars" style={{ flex: 1, minWidth: 'min(100%, 15rem)' }}>
          {[5, 4, 3, 2, 1].map((n) => (
            <div className="r" key={n}>
              <span className="m" style={{ width: '1.5rem' }}>
                {n}★
              </span>
              <i>
                <u style={{ width: `${R.length ? (count(n) / R.length) * 100 : 0}%` }} />
              </i>
              <span className="m">{count(n)}</span>
            </div>
          ))}
        </div>
      </div>
      {R.length ? (
        R.slice()
          .reverse()
          .map((r) => (
            <div className="card" key={r.oid}>
              <b>
                {'★'.repeat(r.r)}
                {'☆'.repeat(5 - r.r)}
              </b>{' '}
              <span className="m">
                {r.cust} · order #{r.oid}
              </span>
              <p style={{ margin: '0.375rem 0 0' }}>{r.t}</p>
              {r.reply ? (
                <p className="m" style={{ borderLeft: '3px solid var(--acc)', paddingLeft: '0.625rem' }}>
                  Your reply: {r.reply}
                </p>
              ) : (
                <button className="btn alt" style={{ marginTop: '0.5rem' }} onClick={() => setReplyTo(r.oid)}>
                  Reply
                </button>
              )}
            </div>
          ))
      ) : (
        <Empty style={{ padding: '2.5rem' }}>No reviews yet. They appear here once customers rate their delivered orders.</Empty>
      )}
      {replyTo !== null && (
        <Modal
          title="Reply to review"
          onClose={() => setReplyTo(null)}
          actions={
            <button
              className="btn"
              onClick={() => {
                if (!text.trim()) return toast('Write a reply');
                s.replyReview(replyTo, text.trim());
                setReplyTo(null);
                setText('');
                toast('Reply posted');
              }}
            >
              Post reply
            </button>
          }
        >
          <textarea rows={3} aria-label="Reply" placeholder="Thank the customer or address their concern" value={text} onChange={(e) => setText(e.target.value)} />
        </Modal>
      )}
    </>
  );
}
