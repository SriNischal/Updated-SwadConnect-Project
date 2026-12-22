import { useState } from 'react';
import { Field, Switch, useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import type { RestaurantProfile } from '../types';
import { PartnerHeading, PartnerSection } from '../components/PartnerUI';
import { PartnerIcon } from '../components/PartnerIcon';

type TextKey = { [K in keyof RestaurantProfile]: RestaurantProfile[K] extends boolean ? never : K }[keyof RestaurantProfile];

export default function Profile() {
  const s = usePartner();
  const toast = useToast();
  const [p, setP] = useState<RestaurantProfile>(s.p);
  const [leave, setLeave] = useState(s.leave);
  const [error,setError]=useState('');

  const bind = (k: TextKey, type = 'text') => ({
    id: `p_${k}`,
    type,
    value: p[k],
    onValue: (v: string) => {setP(old=>({...old,[k]:type === 'number'?+v||0:v}));if(k==='name')setError('');},
  });

  return (
    <>
      <PartnerHeading title="Restaurant profile" description="Manage your storefront, address, contact details and opening hours."/>
      <div className="partner-profile-grid">
      <section className="card partner-panel partner-profile-store">
        <PartnerSection title="Basics" icon="store"/>
        <div className="form partner-profile-fields">
          <div className="f"><Field label="Restaurant name" {...bind('name')} aria-invalid={!!error} aria-describedby={error?"restaurant-name-error":undefined}/>{error&&<p className="partner-field-error" role="alert" id="restaurant-name-error">{error}</p>}</div>
          <Field label="Cuisines" span="h6" placeholder="Comma separated, e.g. Biryani, Mughlai" {...bind('cuisines')} />
          <div className="f">
            <label className="lab" htmlFor="p_desc">
              Description
            </label>
            <textarea id="p_desc" rows={3} value={p.desc} onChange={(e) => setP({ ...p, desc: e.target.value })} />
          </div>
          <Field label="Price for two (₹)" span="h4" {...bind('two', 'number')} />
          <Field label="Cover image URL" span="h4" {...bind('cover')} />
          <Field label="Logo URL" span="h4" {...bind('logo')} />
        </div>
      </section>
      <section className="card partner-panel partner-profile-profile">
        <PartnerSection title="Contact" icon="profile"/>
        <div className="form partner-profile-fields">
          <Field label="Owner name" span="h4" {...bind('owner')} />
          <Field label="Phone" span="h4" {...bind('phone', 'tel')} />
          <Field label="Email" span="h4" {...bind('email', 'email')} />
        </div>
      </section>
      <section className="card partner-panel partner-profile-pin">
        <PartnerSection title="Kitchen address" icon="pin"/>
        <div className="form partner-profile-fields">
          <Field label="Street address" {...bind('street')} />
          <Field label="Area" span="h4" {...bind('area')} />
          <Field label="City" span="h4" {...bind('city')} />
          <Field label="Pincode" span="h4" {...bind('pin')} />
        </div>
      </section>
      <section className="card partner-panel partner-profile-clock">
        <PartnerSection title="Service and pricing" icon="clock"/>
        <div className="form partner-profile-fields">
          <Field label="Opens at" span="h3" {...bind('opens', 'time')} />
          <Field label="Closes at" span="h3" {...bind('closes', 'time')} />
          <Field label="Delivery time (min)" span="h3" {...bind('eta', 'number')} />
          <Field label="Delivery fee (₹)" span="h3" {...bind('fee', 'number')} />
          <Field label="Minimum order (₹)" span="h6" {...bind('min', 'number')} />
          <Field label="Offer banner" span="h6" placeholder="Flat 20% off above ₹499" {...bind('banner')} />
          <div className="f partner-switch-row">
            <Switch checked={p.veg} label="Pure vegetarian kitchen" onChange={() => setP({ ...p, veg: !p.veg })} /> Pure vegetarian kitchen
          </div>
        </div>
      </section>
      <section className="card partner-panel partner-profile-clock">
        <PartnerSection title="Day off" icon="clock"/>
        {s.leave && <p className="m">Scheduled: {s.leave}</p>}
        <div className="partner-dayoff">
          <input type="date" aria-label="Day off" value={leave} onChange={(e) => setLeave(e.target.value)}  />
          <button className="btn alt" onClick={() => (s.setLeave(leave), toast(leave ? 'Day off scheduled' : 'Day off cleared'))}>
            Save day off
          </button>
        </div>
      </section>
      </div>
      <div className="partner-save-bar"><button
        className="btn"
        
        onClick={() => {
          if(!p.name.trim()){setError('Restaurant name is required');document.getElementById('p_name')?.focus();return;}
          s.saveProfile(p);
          toast('Profile saved');
        }}
      >
        <PartnerIcon name="check"/> Save profile
      </button></div>
    </>
  );
}
