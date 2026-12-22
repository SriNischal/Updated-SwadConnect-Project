import { useState } from 'react';
import { Field, Switch, useToast } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import type { RestaurantProfile } from '../types';

type TextKey = { [K in keyof RestaurantProfile]: RestaurantProfile[K] extends boolean ? never : K }[keyof RestaurantProfile];

export default function Profile() {
  const s = usePartner();
  const toast = useToast();
  const [p, setP] = useState<RestaurantProfile>(s.p);
  const [leave, setLeave] = useState(s.leave);

  const bind = (k: TextKey, type = 'text') => ({
    id: `p_${k}`,
    type,
    value: p[k],
    onValue: (v: string) => setP({ ...p, [k]: type === 'number' ? +v || 0 : v }),
  });

  return (
    <>
      <h1>Restaurant profile</h1>
      <div className="card">
        <h2>Basics</h2>
        <div className="form">
          <Field label="Restaurant name" span="h6" {...bind('name')} />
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
      </div>
      <div className="card">
        <h2>Contact</h2>
        <div className="form">
          <Field label="Owner name" span="h4" {...bind('owner')} />
          <Field label="Phone" span="h4" {...bind('phone', 'tel')} />
          <Field label="Email" span="h4" {...bind('email', 'email')} />
        </div>
      </div>
      <div className="card">
        <h2>Kitchen address</h2>
        <div className="form">
          <Field label="Street address" {...bind('street')} />
          <Field label="Area" span="h4" {...bind('area')} />
          <Field label="City" span="h4" {...bind('city')} />
          <Field label="Pincode" span="h4" {...bind('pin')} />
        </div>
      </div>
      <div className="card">
        <h2>Service and pricing</h2>
        <div className="form">
          <Field label="Opens at" span="h3" {...bind('opens', 'time')} />
          <Field label="Closes at" span="h3" {...bind('closes', 'time')} />
          <Field label="Delivery time (min)" span="h3" {...bind('eta', 'number')} />
          <Field label="Delivery fee (₹)" span="h3" {...bind('fee', 'number')} />
          <Field label="Minimum order (₹)" span="h6" {...bind('min', 'number')} />
          <Field label="Offer banner" span="h6" placeholder="Flat 20% off above ₹499" {...bind('banner')} />
          <div className="f" style={{ display: 'flex', alignItems: 'center', gap: '0.625rem' }}>
            <Switch checked={p.veg} label="Pure vegetarian kitchen" onChange={() => setP({ ...p, veg: !p.veg })} /> Pure vegetarian kitchen
          </div>
        </div>
      </div>
      <div className="card">
        <h2>Day off</h2>
        {s.leave && <p className="m">Scheduled: {s.leave}</p>}
        <div className="seg">
          <input type="date" aria-label="Day off" value={leave} onChange={(e) => setLeave(e.target.value)} style={{ maxWidth: '13.75rem' }} />
          <button className="btn alt" onClick={() => (s.setLeave(leave), toast(leave ? 'Day off scheduled' : 'Day off cleared'))}>
            Save day off
          </button>
        </div>
      </div>
      <button
        className="btn"
        style={{ width: '100%', padding: '0.875rem' }}
        onClick={() => {
          if (!p.name.trim()) return toast('Restaurant name is required');
          s.saveProfile(p);
          toast('Profile saved');
        }}
      >
        Save profile
      </button>
    </>
  );
}
