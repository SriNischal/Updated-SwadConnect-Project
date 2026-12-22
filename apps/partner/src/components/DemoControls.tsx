import { useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import { beep } from '../lib/beep';

/** Prototype-only controls. Remove when orders come from the API. */
export function DemoControls() {
  const s = usePartner();
  const toast = useToast();
  return (
    <div className="demo">
      Demo controls:
      <button className="btn alt" onClick={s.toggleApproved}>
        {s.approved ? 'Revoke approval' : 'Approve kitchen'}
      </button>
      <button
        className="btn alt"
        disabled={!(s.approved && s.accepting)}
        onClick={() => {
          const msg = s.placeTestOrder();
          if (msg !== 'Add an in-stock dish first') beep();
          toast(msg);
        }}
      >
        Place test customer order
      </button>
      {!s.approved && <span>Orders arrive only after approval.</span>}
    </div>
  );
}
