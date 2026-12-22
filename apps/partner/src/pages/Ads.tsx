import { useState } from 'react';
import { Badge, Empty, Modal, Switch, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { usePartner } from '../store/usePartnerStore';
import { ListCard, PageHead } from '../components/SimpleList';

export default function Ads() {
  const s = usePartner();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ t: '', b: 200, d: 7 });

  return (
    <>
      <PageHead
        title="Ads"
        action={
          <button className="btn" disabled={!s.dishes.length} onClick={() => (setF({ t: s.dishes[0]?.n ?? '', b: 200, d: 7 }), setOpen(true))}>
            + Start campaign
          </button>
        }
      />
      {s.ads.length ? (
        s.ads.map((a) => (
          <ListCard
            key={a.id}
            actions={
              <>
                <Switch checked={a.on} label="Campaign running" onChange={() => s.toggleAd(a.id)} />
                <button className="btn alt" aria-label="Delete campaign" onClick={() => s.deleteAd(a.id)}>
                  🗑
                </button>
              </>
            }
          >
            <b>{a.t}</b> <Badge tone={a.on ? 'ok' : 'warn'}>{a.on ? 'Running' : 'Paused'}</Badge>
            <div className="m">
              {inr(a.b)} per day for {a.d} days · up to {inr(a.b * a.d)} in total
            </div>
          </ListCard>
        ))
      ) : (
        <Empty style={{ padding: '3.125rem' }}>No campaigns yet. Start one to promote your bestseller.</Empty>
      )}
      {open && (
        <Modal
          title="Start ad campaign"
          onClose={() => setOpen(false)}
          actions={
            <button
              className="btn"
              onClick={() => {
                s.addAd({ t: f.t, b: f.b || 0, d: f.d || 1 });
                setOpen(false);
                toast('Campaign started');
              }}
            >
              Start campaign
            </button>
          }
        >
          <div className="form">
            <div className="f">
              <label className="lab" htmlFor="a_t">
                Dish to promote
              </label>
              <select id="a_t" value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })}>
                {s.dishes.map((x) => (
                  <option key={x.id}>{x.n}</option>
                ))}
              </select>
            </div>
            <div className="f h6">
              <label className="lab" htmlFor="a_b">
                Budget per day (₹)
              </label>
              <input id="a_b" type="number" min={50} value={f.b} onChange={(e) => setF({ ...f, b: +e.target.value })} />
            </div>
            <div className="f h6">
              <label className="lab" htmlFor="a_d">
                Run for (days)
              </label>
              <input id="a_d" type="number" min={1} max={30} value={f.d} onChange={(e) => setF({ ...f, d: +e.target.value })} />
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
