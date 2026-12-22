import { useState } from 'react';
import { Badge, Modal, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { PREP_TIMES, REJECT_REASONS, STATUS_LABEL } from '../data/constants';
import { usePartner } from '../store/usePartnerStore';
import type { PartnerOrder } from '../types';

export function OrderRow({ o }: { o: PartnerOrder }) {
  const s = usePartner();
  const toast = useToast();
  const [modal, setModal] = useState<'accept' | 'reject' | null>(null);
  const minsAgo = Math.max(0, Math.round((Date.now() - o.at) / 60000));
  const move = (to: PartnerOrder['st']) => toast(s.moveOrder(o.id, to));

  const actions = {
    placed: (
      <>
        <button className="btn" onClick={() => setModal('accept')}>
          Accept
        </button>
        <button className="btn bad" onClick={() => setModal('reject')}>
          Reject
        </button>
      </>
    ),
    accepted: (
      <button className="btn" onClick={() => move('ready')}>
        Mark ready
      </button>
    ),
    ready: (
      <button className="btn alt" onClick={() => move('picked')}>
        Demo: rider picks up
      </button>
    ),
    picked: (
      <button className="btn alt" onClick={() => move('delivered')}>
        Demo: delivered
      </button>
    ),
    delivered: null,
    rejected: null,
    cancelled: null,
  }[o.st];

  return (
    <div className="ord">
      <div>
        <b>
          #{o.id} · {o.cust}
        </b>{' '}
        <Badge>{STATUS_LABEL[o.st]}</Badge>
        <div className="m">
          {o.items} · {inr(o.sub)} · {minsAgo} min ago{o.eta ? ` · prep ${o.eta} min` : ''}
        </div>
        {o.note && (
          <div className="m" style={{ color: 'var(--warn)' }}>
            Customer note: {o.note}
          </div>
        )}
        {o.why && <div className="m">Reason: {o.why}</div>}
      </div>
      <div className="seg">{actions}</div>

      {modal === 'accept' && (
        <Modal title={`Accept order #${o.id}`} onClose={() => setModal(null)}>
          <p className="m">How long will it take to prepare? Delivery partners arrive based on this.</p>
          <div className="seg">
            {PREP_TIMES.map((x) => (
              <button
                key={x}
                className="chip"
                onClick={() => {
                  s.acceptOrder(o.id, x);
                  setModal(null);
                  toast(`Accepted. Prep time ${x} min`);
                }}
              >
                {x} min
              </button>
            ))}
          </div>
        </Modal>
      )}
      {modal === 'reject' && (
        <Modal title={`Reject order #${o.id}`} onClose={() => setModal(null)}>
          <p className="m">Pick a reason. The customer is refunded.</p>
          {REJECT_REASONS.map((r) => (
            <button
              key={r}
              className="btn alt"
              style={{ display: 'block', width: '100%', marginBottom: '0.5rem', textAlign: 'left' }}
              onClick={() => {
                s.rejectOrder(o.id, r);
                setModal(null);
                toast('Order rejected. Customer refunded.');
              }}
            >
              {r}
            </button>
          ))}
        </Modal>
      )}
    </div>
  );
}
