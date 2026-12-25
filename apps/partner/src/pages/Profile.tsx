import { canUseDeviceLocation,currentDevicePosition } from '@swad/shared';
import { Link } from 'react-router-dom';
import { CONNECTED, connected } from '../services/connected';
import { useState } from 'react';
import { Field, Switch, useToast, loadGoogleMaps } from '@swad/ui';
import { usePartner } from '../store/usePartnerStore';
import type { RestaurantProfile } from '../types';
import { PartnerHeading, PartnerSection } from '../components/PartnerUI';
import { PartnerIcon } from '../components/PartnerIcon';
import { PhotoField } from '../components/PhotoField';

type TextKey = { [K in keyof RestaurantProfile]-?: RestaurantProfile[K] extends string|number ? K : never }[keyof RestaurantProfile];

export default function Profile() {
  const s = usePartner();
  const toast = useToast();
  const [p, setP] = useState<RestaurantProfile>(s.p);
  const [leave, setLeave] = useState(s.leave);
  const [error,setError]=useState('');
  const [saveError,setSaveError]=useState('');
  const [saving,setSaving]=useState(false);
  const [coverBusy,setCoverBusy]=useState(false);
  const [logoBusy,setLogoBusy]=useState(false);
  const [mapStatus,setMapStatus]=useState('');
  const [locating,setLocating]=useState(false);
  const mapKey=import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  async function geocodeKitchen(){
    if(!p.street.trim()||!p.city.trim()||!p.area.trim()){setMapStatus('Enter street, area and city first.');return;}
    const address=[p.street,p.area,p.city,p.pin,'India'].filter(Boolean).join(', ');
    setLocating(true);setMapStatus('Finding kitchen address…');
    try{
      const maps=await loadGoogleMaps(mapKey);
      const lib=await maps.importLibrary('geocoding') as {Geocoder:new()=>{geocode:(o:{address:string;region:string})=>Promise<{results:{formatted_address:string;geometry:{location:{lat:()=>number;lng:()=>number}}}[]}>}};
      const result=await new lib.Geocoder().geocode({address,region:'IN'});
      const point=result.results[0];
      if(!point)throw new Error('No address match found.');
      setP(old=>({...old,coordinates:{lat:point.geometry.location.lat(),lng:point.geometry.location.lng()}}));
      setMapStatus('Matched '+point.formatted_address+'. Verify the pin before saving.');
    }catch(e){setMapStatus(e instanceof Error?e.message:'Unable to find location. Enter coordinates manually.');}
    finally{setLocating(false);}
  }
  function useKitchenGps(){
    if(!canUseDeviceLocation()){setMapStatus('GPS requires permission and HTTPS or localhost.');return;}
    setLocating(true);setMapStatus('Requesting location permission…');
    void currentDevicePosition({enableHighAccuracy:true,timeout:15000,maximumAge:0}).then(pos=>{
      setP(old=>({...old,coordinates:{lat:pos.coords.latitude,lng:pos.coords.longitude}}));
      setMapStatus('GPS pin added. Confirm you are at the kitchen before saving.');setLocating(false);
    }).catch(()=>{setMapStatus('Could not get GPS location. You can use the address or enter coordinates manually.');setLocating(false);});
  }

  const bind = (k: TextKey, type = 'text') => ({
    id: `p_${k}`,
    type,
    value: p[k],
    onValue: (v: string) => {setP(old=>({...old,[k]:type === 'number'?+v||0:v}));if(k==='name')setError('');},
  });

  return (
    <>
      <PartnerHeading title="Restaurant profile" description="Manage your storefront, address, contact details and opening hours."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/verification">Document verification</Link><Link className="btn alt sm" to="/tools/service-area">Delivery area</Link></div>
      <div className="partner-profile-grid">
      <section className="card partner-panel partner-profile-store">
        <PartnerSection title="Basics" icon="store"/>
        <div className="form partner-profile-fields">
          <div className="f"><Field label="Restaurant name" {...bind('name')} aria-invalid={!!error} aria-describedby={error?"restaurant-name-error":undefined}/>{error&&<p className="partner-field-error" role="alert" id="restaurant-name-error">{error}</p>}</div>
          {CONNECTED&&<div className="f"><label className="lab">FSSAI licence reference<input value={p.fssaiNumber??''} onChange={e=>setP({...p,fssaiNumber:e.target.value})}/></label><p className="m">Save the licence reference, then <Link to="/tools/verification">submit a business document for admin review</Link>. Offline review remains available.</p></div>}
          <Field label="Cuisines" span="h6" placeholder="Comma separated, e.g. Biryani, Mughlai" {...bind('cuisines')} />
          <div className="f">
            <label className="lab" htmlFor="p_desc">
              Description
            </label>
            <textarea id="p_desc" rows={3} value={p.desc} onChange={(e) => setP({ ...p, desc: e.target.value })} />
          </div>
          <Field label="Price for two (₹)" span="h4" {...bind('two', 'number')} />
          <PhotoField label="Restaurant cover photo" value={p.cover} onChange={cover=>setP(old=>({...old,cover}))} onBusyChange={setCoverBusy} disabled={saving} allowUrl/>
          <PhotoField label="Restaurant logo" value={p.logo} onChange={logo=>setP(old=>({...old,logo}))} onBusyChange={setLogoBusy} disabled={saving} allowUrl shape="square"/>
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
          {CONNECTED&&<><div className="f h6"><label className="lab">Latitude (optional)<input type="number" step="any" min={-90} max={90} value={p.coordinates?.lat??''} onChange={e=>setP({...p,coordinates:e.target.value?{lat:Number(e.target.value),lng:p.coordinates?.lng??0}:null})}/></label></div><div className="f h6"><label className="lab">Longitude (optional)<input type="number" step="any" min={-180} max={180} value={p.coordinates?.lng??''} onChange={e=>setP({...p,coordinates:e.target.value?{lng:Number(e.target.value),lat:p.coordinates?.lat??0}:null})}/></label></div><p className="m f">Provide accurate kitchen coordinates for nearest-first delivery searches. Without a pin, delivery is limited to the same locality.</p><div className="f sc-feature-actions"><button type="button" className="btn alt" disabled={locating} onClick={useKitchenGps}>Use kitchen GPS</button>{mapKey&&<button type="button" className="btn alt" disabled={locating} onClick={()=>void geocodeKitchen()}>Find address on Google Maps</button>}{p.coordinates&&<a className="btn alt" target="_blank" rel="noreferrer" href={'https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(p.coordinates.lat+','+p.coordinates.lng)}>Verify pin</a>}{p.coordinates&&<button type="button" className="btn alt" onClick={()=>{setP(old=>({...old,coordinates:null}));setMapStatus('Kitchen pin cleared.')}}>Clear pin</button>}</div>{mapStatus&&<p className="m f" role="status">{mapStatus}</p>}</>}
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
      {saveError&&<p className="partner-field-error" role="alert">{saveError}</p>}
      <div className="partner-save-bar"><button
        className="btn" disabled={saving||coverBusy||logoBusy}
        
        onClick={async () => {
          if(!p.name.trim()){setError('Restaurant name is required');document.getElementById('p_name')?.focus();return;}
          setSaveError('');setSaving(true);
          try {
            if(CONNECTED){await connected.command('saveProfile',[p]);const saved=usePartner.getState().p;setP(old=>({...old,cover:saved.cover,logo:saved.logo}));}
            else s.saveProfile(p);
            toast('Restaurant profile saved');
          } catch(e) {setSaveError(e instanceof Error?e.message:'Could not save profile. Try again.');}
          finally {setSaving(false);}
        }}
      >
        <PartnerIcon name="check"/> {saving?"Saving…":"Save profile"}
      </button></div>
    </>
  );
}
