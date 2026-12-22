import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Modal, useToast } from '@swad/ui';
import { closestDemoLocality, INDIA_CITIES, knownLocation, locationLabel, searchLocalDirectory } from '../data/locations';
import { useCustomer } from '../store/useCustomerStore';
import type { Address, DeliveryLocation } from '../types';
import { getDeviceLocation, hasPlacesKey, mountPlacesSearch, reverseLocation, type ResolvedLocation } from '../services/location.service';
import { Icon } from './Icon';

type Draft = Omit<Address,'id'>;
const addressIcon = (label:Address['label']) => label==='Home'?'home':label==='Work'?'briefcase':'pin';

function PlacesSearch({ onSelect }: {onSelect:(value:ResolvedLocation)=>void}) {
  const ref=useRef<HTMLDivElement>(null);
  const [status,setStatus]=useState('Loading Google address search…');
  useEffect(()=>{
    let active=true;
    let cleanup:(()=>void)|undefined;
    if(ref.current) mountPlacesSearch(ref.current,v=>{if(active) onSelect(v);},m=>{if(active) setStatus(m);})
      .then(fn=>{if(active){cleanup=fn;setStatus('');}else fn();})
      .catch(e=>{if(active)setStatus(e instanceof Error?e.message:'Google search is unavailable.');});
    return ()=>{active=false;cleanup?.();};
  },[onSelect]);
  return <div className="places-search"><label className="lab">Search addresses across India</label><div ref={ref}/>{status&&<p className="m" role="status">{status}</p>}</div>;
}

export function LocationModal({ onClose, startAdding=false }: { onClose: () => void; startAdding?:boolean }) {
  const s = useCustomer();
  const toast = useToast();
  const [adding,setAdding]=useState(startAdding);
  const [query,setQuery]=useState('');
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [f,setF]=useState<Draft>({...s.deliveryLocation,label:'Home',line:''});
  const mounted=useRef(true);
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
  const results=useMemo(()=>searchLocalDirectory(query,s.city),[query,s.city]);

  const openForm=useCallback((location:DeliveryLocation,formattedAddress?:string)=>{
    setF({...location,label:'Home',line:formattedAddress??''});
    setAdding(true);
    setMessage('');
    setError('');
  },[]);
  const onPlace=useCallback((value:ResolvedLocation)=>openForm(value.location,value.formattedAddress),[openForm]);
  const useGps=async()=>{
    setBusy(true);
    setMessage('');
    try {
      const point=await getDeviceLocation();
      if(!mounted.current) return;
      if(hasPlacesKey) {
        try {
          const result=await reverseLocation(point);
          if(mounted.current)openForm(result.location,result.formattedAddress);
          return;
        } catch { /* GPS is still useful if reverse lookup fails. */ }
      }
      const nearby=closestDemoLocality(point);
      const l=nearby && nearby.km<=20
        ? {...nearby.location,coordinates:point,coordinateSource:'gps' as const}
        : {city:'',area:'',coordinates:point,coordinateSource:'gps' as const};
      if(mounted.current){
        openForm(l);
        setMessage(nearby&&nearby.km<=20?'GPS location found. Verify the suggested area and enter your house or flat.':'GPS coordinates captured. Enter your city and area to continue.');
      }
    } catch(err){if(mounted.current)setMessage(err instanceof Error?err.message:'Location could not be detected.');}
    finally {if(mounted.current)setBusy(false);}
  };
  const updateName=(field:'city'|'area',value:string)=>{
    setF(old=>({...old,[field]:value,
      ...(field==='city'?{area:'',state:'',pin:''}:{}),
      ...(old.coordinateSource==='gps'?{}:{coordinates:undefined,coordinateSource:undefined}),
    }));
  };
  const validated=()=>{
    if(!f.city.trim()||!f.area.trim()) {setError('Enter your city and area.');document.getElementById(!f.city.trim()?'ad_c':'ad_a')?.focus();return null;}
    if(f.pin?.trim() && !/^\d{6}$/.test(f.pin.trim())) {setError('Enter a valid 6-digit PIN code.');document.getElementById('ad_pin')?.focus();return null;}
    return knownLocation(f);
  };
  const browse=()=>{
    const l=validated(); if(!l)return;
    s.selectLocation(l);toast('Delivery location updated');onClose();
  };
  const save=()=>{
    const l=validated(); if(!l)return;
    if(!f.line.trim()){setError('Enter your house, flat or complete address.');document.getElementById('ad_l')?.focus();return;}
    s.addAddress({...l,label:f.label,line:f.line.trim()});
    toast('Address saved and selected');onClose();
  };

  return (
    <Modal title={adding?'Delivery address':'Choose delivery location'} onClose={onClose}
      closeLabel={adding?'Cancel':'Close'}
      actions={adding?<><button className="btn alt" onClick={browse}>Use area only</button><button className="btn" onClick={save}>Save address</button></>:undefined}>
      {adding ? (
        <div className="form location-form" onChange={()=>setError('')}>
          <button className="link f" type="button" onClick={()=>{setAdding(false);setMessage('');setError('');}}><Icon name="arrowL"/> Back to location search</button>
          {message&&<p className="m f location-status" role="status">{message}</p>}
          {error&&<p className="f field-error" role="alert">{error}</p>}
          <div className="f">
            <label className="lab" htmlFor="ad_l">House / flat / complete address</label>
            <input id="ad_l" autoComplete="street-address" placeholder="Flat, building, street, landmark" value={f.line} onChange={e=>setF({...f,line:e.target.value})}/>
          </div>
          <div className="f h6">
            <label className="lab" htmlFor="ad_c">City / town / village</label>
            <input id="ad_c" list="india-city-list" autoComplete="address-level2" placeholder="Enter any city in India" value={f.city} onChange={e=>updateName('city',e.target.value)}/>
            <datalist id="india-city-list">{INDIA_CITIES.map(c=><option key={c.city} value={c.city}/>)}</datalist>
          </div>
          <div className="f h6">
            <label className="lab" htmlFor="ad_a">Area / locality</label>
            <input id="ad_a" autoComplete="address-level3" placeholder="Neighbourhood or locality" value={f.area} onChange={e=>updateName('area',e.target.value)}/>
          </div>
          <div className="f h6">
            <label className="lab" htmlFor="ad_state">State / union territory</label>
            <input id="ad_state" autoComplete="address-level1" placeholder="State (optional)" value={f.state??''} onChange={e=>setF({...f,state:e.target.value})}/>
          </div>
          <div className="f h6">
            <label className="lab" htmlFor="ad_pin">PIN code</label>
            <input id="ad_pin" inputMode="numeric" autoComplete="postal-code" maxLength={6} placeholder="6 digits (optional for demo)" value={f.pin??''} onChange={e=>setF({...f,pin:e.target.value.replace(/\D/g,'')})}/>
          </div>
          {f.coordinates&&<div className="f location-pin-note"><Icon name="pin"/><span className="m">{f.coordinateSource==='gps'?'Device location captured':f.coordinateSource==='google'?'Map location selected':'Approximate locality centre selected'}</span><button className="link" onClick={()=>setF({...f,coordinates:undefined,coordinateSource:undefined})}>Remove pin</button></div>}
          <div className="f">
            <label className="lab">Save as</label>
            <div className="seg">{(['Home','Work','Other'] as const).map(l=><button key={l} type="button" aria-pressed={f.label===l} className={`chip${f.label===l?' on':''}`} onClick={()=>setF({...f,label:l})}><Icon name={addressIcon(l)}/> {l}</button>)}</div>
          </div>
        </div>
      ) : (
        <div className="location-picker">
          <button className="opt gps-action" disabled={busy} onClick={useGps}>
            <Icon name="locate" style={{color:'var(--acc)'}}/>
            <span className="g"><b>{busy?'Finding your location…':'Use current location'}</b><div className="m">GPS · permission required</div></span>
            <Icon name="chevronR"/>
          </button>
          {message&&<p className="m location-status" role="status">{message}</p>}
          {hasPlacesKey&&<PlacesSearch onSelect={onPlace}/>}
          <div className="location-search">
            <label className="lab" htmlFor="location-search">{hasPlacesKey?'Search sample areas and cities':'Search city or area'}</label>
            <div className="location-search-input"><Icon name="search"/><input id="location-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="e.g. Benz Circle, Hyderabad, Mumbai" autoComplete="off"/></div>
          </div>
          {!query&&<div className="saved-addresses-list">
            <div className="head"><h3><Icon name="bookmark"/> Saved addresses</h3><button className="link" onClick={()=>openForm(s.deliveryLocation)}>+ Add new</button></div>
            {s.addresses.length===0&&<p className="m">Save your first delivery address.</p>}
            {s.addresses.map(a=>(
              <button key={a.id} className={`opt${s.addressId===a.id?' on':''}`} aria-pressed={s.addressId===a.id} onClick={()=>{s.selectAddress(a.id);onClose();}}>
                <Icon name={addressIcon(a.label)}/><span className="g"><b>{a.label}</b><span className="m address-copy">{a.line}, {locationLabel(a)}</span></span>
                {s.addressId===a.id&&<Icon name="check" style={{color:'var(--ok)'}}/>}
              </button>
            ))}
          </div>}
          <div className="location-results" aria-label="Location results">
            <h3>{query?'Matching areas and cities':'Popular areas and cities'}</h3>
            {results.length?results.map(l=>
              <button className="opt location-result" key={`${l.city}:${l.area}`} onClick={()=>{s.selectLocation(l);toast('Delivery location updated');onClose();}}>
                <Icon name="pin"/><span className="g"><b>{l.area||l.city}</b><span className="m address-copy">{[l.area?l.city:undefined,l.state].filter(Boolean).join(', ')}</span></span><Icon name="chevronR"/>
              </button>
            ):<p className="m">No match in the sample directory. Enter your complete address below.</p>}
          </div>
          <button className="btn alt location-manual" onClick={()=>openForm(query?{city:'',area:query}:s.deliveryLocation)}>+ Enter address manually</button>
          {!hasPlacesKey&&<p className="m location-note">Sample directory and manual entry are available. Live India-wide autocomplete can be enabled with Google Places.</p>}
        </div>
      )}
    </Modal>
  );
}
