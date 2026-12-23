import { CONNECTED, connected } from '../services/connected';
import { useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import { beep } from '../lib/beep';
import { PartnerIcon } from './PartnerIcon';

/** Prototype-only controls. Remove when orders come from the API. */
export function DemoControls() {
  const s=usePartner();
  const toast=useToast();
  if(CONNECTED)return null;
  return <section className="partner-demo-controls" aria-label="Demo controls">
    <div><b>Demo controls</b><span className="m">Simulate approval and customer orders for testing.</span></div>
    <div className="seg">
      <button className="btn alt sm" onClick={s.toggleApproved}>{s.approved?'Revoke approval':'Approve kitchen'}</button>
      <button className="btn alt sm" disabled={!(s.approved&&s.accepting)} onClick={()=>{const msg=s.placeTestOrder();if(msg!=='Add an in-stock dish first')beep();toast(msg);}}><PartnerIcon name="plus"/> Place test customer order</button>
    </div>
    {!s.approved&&<p className="m">Orders arrive only after approval.</p>}
  </section>;
}
