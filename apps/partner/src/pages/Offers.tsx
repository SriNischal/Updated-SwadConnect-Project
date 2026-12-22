import { useState } from 'react';
import { Badge, Empty, Modal, Switch, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { usePartner } from '../store/usePartnerStore';
import { ListCard, PageHead } from '../components/SimpleList';

export default function Offers() {
  const s = usePartner();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ t: '', pct: 20, min: 499 });

  return (
    <>
      <PageHead
        title="Offers"
        action={
          <button className="btn" onClick={() => setOpen(true)}>
            + Create offer
          </button>
        }
      />
      {s.offers.length ? (
        s.offers.map((o) => (
          <ListCard
            key={o.id}
            actions={
              <>
                <Switch checked={o.on} label="Offer live" onChange={() => s.toggleOffer(o.id)} />
                <button className="btn alt" aria-label="Delete offer" onClick={() => s.deleteOffer(o.id)}>
                  🗑
                </button>
              </>
            }
          >
            <b>{o.t}</b> <Badge tone={o.on ? 'ok' : 'warn'}>{o.on ? 'Live' : 'Paused'}</Badge>
            <div className="m">
              {o.pct}% off{o.min ? ` above ${inr(o.min)}` : ''}
            </div>
          </ListCard>
        ))
      ) : (
        <Empty style={{ padding: '3.125rem' }}>No offers yet. Create one, for example 20% off above ₹499.</Empty>
      )}
      {open && (
        <Modal
          title="Create offer"
          onClose={() => setOpen(false)}
          actions={
            <button
              className="btn"
              onClick={() => {
                if (!f.t.trim()) return toast('Name the offer');
                s.addOffer({ t: f.t.trim(), pct: Math.min(80, f.pct || 0), min: f.min || 0 });
                setOpen(false);
                setF({ t: '', pct: 20, min: 499 });
                toast('Offer created');
              }}
            >
              Create offer
            </button>
          }
        >
          <div className="form">
            <div className="f">
              <label className="lab" htmlFor="o_t">
                Offer name
              </label>
              <input id="o_t" placeholder="Weekend special" value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })} />
            </div>
            <div className="f h6">
              <label className="lab" htmlFor="o_p">
                Discount (%)
              </label>
              <input id="o_p" type="number" min={1} max={80} value={f.pct} onChange={(e) => setF({ ...f, pct: +e.target.value })} />
            </div>
            <div className="f h6">
              <label className="lab" htmlFor="o_m">
                Minimum order (₹)
              </label>
              <input id="o_m" type="number" min={0} value={f.min} onChange={(e) => setF({ ...f, min: +e.target.value })} />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
