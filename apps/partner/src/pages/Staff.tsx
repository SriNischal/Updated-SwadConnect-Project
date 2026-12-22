import { useState } from 'react';
import { Badge,Empty,Modal,useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import type { StaffMember } from '../types';
import { ListCard,PageHead } from '../components/SimpleList';
import { PartnerIcon } from '../components/PartnerIcon';
const ROLES:StaffMember['r'][]=['Manager','Kitchen','Cashier'];
export default function Staff(){
  const s=usePartner();const toast=useToast();const [open,setOpen]=useState(false);const [f,setF]=useState<Omit<StaffMember,'id'>>({n:'',p:'',r:'Manager'});const [error,setError]=useState('');const [remove,setRemove]=useState<StaffMember|null>(null);
  return <>
    <PageHead title="Staff" description={`${s.staff.length} team members · manage restaurant staff`} action={<button className="btn" onClick={()=>{setError('');setOpen(true);}}><PartnerIcon name="plus"/> Add staff</button>}/>
    {s.staff.length?<div className="partner-record-grid">{s.staff.map(m=><ListCard key={m.id} icon="profile" actions={<button className="btn bad" aria-label={`Remove ${m.n}`} onClick={()=>setRemove(m)}><PartnerIcon name="trash"/> Remove</button>}>
      <div className="partner-record-title"><b>{m.n}</b><Badge tone="mute">{m.r}</Badge></div><p className="m">{m.p||'No phone added'}</p>
    </ListCard>)}</div>:<Empty>No staff added. Add your first team member.</Empty>}
    <p className="m partner-footnote">Staff roles are saved in the demo; role-based permissions are not enforced yet.</p>
    {open&&<Modal title="Add staff member" onClose={()=>setOpen(false)} actions={<button className="btn" onClick={()=>{if(!f.n.trim()){setError('Enter a name');return;}s.addStaff({...f,n:f.n.trim()});setOpen(false);setF({n:'',p:'',r:'Manager'});toast('Staff added');}}>Add staff</button>}>
      <div className="form"><div className="f"><label className="lab" htmlFor="s_n">Name</label><input id="s_n" value={f.n} aria-invalid={!!error} aria-describedby={error?'staff-error':undefined} onChange={e=>{setF({...f,n:e.target.value});setError('');}}/>{error&&<p className="partner-field-error" id="staff-error" role="alert">{error}</p>}</div>
        <div className="f h6"><label className="lab" htmlFor="s_p">Phone</label><input id="s_p" type="tel" value={f.p} onChange={e=>setF({...f,p:e.target.value})}/></div>
        <div className="f h6"><label className="lab" htmlFor="s_r">Role</label><select id="s_r" value={f.r} onChange={e=>setF({...f,r:e.target.value as StaffMember['r']})}>{ROLES.map(r=><option key={r}>{r}</option>)}</select></div>
      </div>
    </Modal>}
    {remove&&<Modal title="Remove staff member?" onClose={()=>setRemove(null)} actions={<button className="btn bad" onClick={()=>{s.deleteStaff(remove.id);setRemove(null);}}>Remove staff</button>}><p>Remove {remove.n} from the team?</p></Modal>}
  </>;
}
