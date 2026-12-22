import { useState } from 'react';
import { Badge, Empty, Modal, useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import type { StaffMember } from '../types';
import { ListCard, PageHead } from '../components/SimpleList';

const ROLES: StaffMember['r'][] = ['Manager', 'Kitchen', 'Cashier'];

export default function Staff() {
  const s = usePartner();
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState<Omit<StaffMember, 'id'>>({ n: '', p: '', r: 'Manager' });

  return (
    <>
      <PageHead
        title="Staff"
        action={
          <button className="btn" onClick={() => setOpen(true)}>
            + Add staff
          </button>
        }
      />
      {s.staff.length ? (
        s.staff.map((m) => (
          <ListCard
            key={m.id}
            actions={
              <button className="btn alt" aria-label={`Remove ${m.n}`} onClick={() => s.deleteStaff(m.id)}>
                🗑
              </button>
            }
          >
            <b>{m.n}</b> <Badge>{m.r}</Badge>
            <div className="m">{m.p || 'No phone added'}</div>
          </ListCard>
        ))
      ) : (
        <Empty style={{ padding: '3.125rem' }}>No staff added. You are the only person who can use this app.</Empty>
      )}
      {open && (
        <Modal
          title="Add staff member"
          onClose={() => setOpen(false)}
          actions={
            <button
              className="btn"
              onClick={() => {
                if (!f.n.trim()) return toast('Enter a name');
                s.addStaff({ ...f, n: f.n.trim() });
                setOpen(false);
                setF({ n: '', p: '', r: 'Manager' });
                toast('Staff added');
              }}
            >
              Add staff
            </button>
          }
        >
          <div className="form">
            <div className="f">
              <label className="lab" htmlFor="s_n">
                Name
              </label>
              <input id="s_n" value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} />
            </div>
            <div className="f h6">
              <label className="lab" htmlFor="s_p">
                Phone
              </label>
              <input id="s_p" type="tel" value={f.p} onChange={(e) => setF({ ...f, p: e.target.value })} />
            </div>
            <div className="f h6">
              <label className="lab" htmlFor="s_r">
                Role
              </label>
              <select id="s_r" value={f.r} onChange={(e) => setF({ ...f, r: e.target.value as StaffMember['r'] })}>
                {ROLES.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
