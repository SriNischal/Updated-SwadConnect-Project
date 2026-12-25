import { Link } from 'react-router-dom';
import { CONNECTED, connected } from '../services/connected';
import { useState } from 'react';
import { Badge, Field, useToast } from '@swad/ui';
import { DOC_NAMES } from '../data/constants';
import { useRider } from '../store/useRiderStore';
import type { DocKey, RiderProfile } from '../types';
import { RiderHeading, RiderSection } from '../components/RiderUI';
import { RiderIcon } from '../components/RiderIcon';

const DOC_STATE=['Not uploaded','Under review','Verified'];

export default function Profile() {
  const s=useRider();
  const toast=useToast();
  const [p,setP]=useState<RiderProfile>(s.p);
  const [nameError,setNameError]=useState(''),[saving,setSaving]=useState(false),[saveError,setSaveError]=useState('');
  const keys=Object.keys(DOC_NAMES) as DocKey[];
  const verified=keys.filter(k=>s.docs[k]===2).length;
  const bind=(k:keyof RiderProfile)=>({id:`p_${k}`,value:p[k],onValue:(v:string)=>{setP(old=>({...old,[k]:v}));if(k==='name')setNameError('');}});
  return <>
    <RiderHeading title="Profile" description="Manage documents, personal details and payment information."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/documents">Verification options</Link><Link className="btn alt sm" to="/tools/alerts">Alert preferences</Link></div>
    {CONNECTED?<section className="card rider-panel rider-documents"><RiderSection title="Rider eligibility" icon="shield" actions={<Badge tone={s.kycStatus==='verified'?'ok':'warn'}>{s.kycStatus??'Pending'}</Badge>}/><p className="m">Review identity and vehicle eligibility through an offline admin review. Do not upload personal documents or banking credentials in this pilot.</p><Link className="btn alt" to="/tools/documents">View verification request</Link></section>:<section className="card rider-panel rider-documents">
      <RiderSection title="Documents" icon="shield" actions={<Badge tone={verified===keys.length?'ok':'warn'}>{verified}/{keys.length} verified</Badge>}/>
      <progress className="bonus-progress document-progress" max={keys.length} value={verified} aria-label="Documents verified"/>
      <div className="rider-doc-list">
        {keys.map(k=><div className="rider-doc" key={k}>
          <span className="record-icon"><RiderIcon name={s.docs[k]===2?'check':'document'}/></span>
          <div className="doc-name"><b>{DOC_NAMES[k]}</b><Badge tone={s.docs[k]===2?'ok':s.docs[k]===1?'warn':'mute'}>{DOC_STATE[s.docs[k]]}</Badge></div>
          {!CONNECTED&&s.docs[k]===0&&<button className="btn alt sm" aria-label={`Upload ${DOC_NAMES[k]}`} onClick={()=>s.uploadDoc(k)}><RiderIcon name="upload"/> Upload</button>}
        </div>)}
      </div>
      {CONNECTED?<p className="m">Verification is performed by an admin after offline document review. Do not upload personal documents to this local project.</p>:<div className="rider-demo-controls"><div><b>Demo verification</b><span className="m">No actual file is uploaded. Verification is simulated.</span></div><button className="btn alt sm" onClick={()=>{s.verifyAll();toast('All documents verified');}}>Demo: verify all</button></div>}
    </section>}
    <form className="rider-profile-form" noValidate onSubmit={async e=>{
      e.preventDefault();
      if(!p.name.trim()){setNameError('Name is required');document.getElementById('p_name')?.focus();return;}
      if(saving)return;setSaving(true);setSaveError('');try{if(CONNECTED)await connected.command('saveProfile',[p]);else s.saveProfile(p);toast('Profile saved');}catch(e){setSaveError(e instanceof Error?e.message:'Unable to save profile');}finally{setSaving(false);}
    }}>
      <div className="rider-profile-grid">
        <section className="card rider-panel rider-personal">
          <RiderSection title="Personal and vehicle" icon="profile"/>
          <div className="form rider-form-fields">
            <div className="full-field"><Field label="Full name" {...bind('name')} autoComplete="name" aria-invalid={!!nameError} aria-describedby={nameError?'rider-name-error':undefined}/>
              {nameError&&<p className="rider-field-error" id="rider-name-error" role="alert">{nameError}</p>}
            </div>
            <Field label="Phone" type="tel" autoComplete="tel" {...bind('phone')}/>
            <Field label="Vehicle" {...bind('vehicle')}/>
            <Field label="Vehicle number" {...bind('plate')}/>
            <Field label="City" {...bind('city')}/>
          </div>
        </section>
        {!CONNECTED&&<div className="rider-profile-secondary">
          <section className="card rider-panel">
            <RiderSection title="Bank account" icon="bank"/>
            <div className="form rider-form-fields">
              <Field label="Account number" inputMode="numeric" autoComplete="off" {...bind('bank')}/>
              <Field label="IFSC code" autoComplete="off" {...bind('ifsc')}/>
            </div>
            <p className="m rider-footnote">{CONNECTED?"Bank details are not stored. Use a payment provider for bank verification.":"Demo data is stored in this browser. Avoid entering real banking details."}</p>
          </section>
          <section className="card rider-panel">
            <RiderSection title="Emergency contact" icon="phone"/>
            <div className="form rider-form-fields">
              <Field label="Name" {...bind('emg')}/>
              <Field label="Phone" type="tel" {...bind('emgp')}/>
            </div>
          </section>
        </div>}
      </div>
      {CONNECTED&&<p className="m">Changes to name, city, vehicle or registration may require renewed review and taking you offline. Finish any active assignment first.</p>}{saveError&&<p role="alert" className="rider-field-error">{saveError}</p>}<div className="rider-save-bar"><button className="btn" disabled={saving} type="submit"><RiderIcon name="check"/> Save profile</button></div>
    </form>
  </>;
}
