import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { isNativeMobile, type ConnectedClient, type ServerState } from '@swad/shared';
import { ToastContext, useToast } from './Toast';
import { Modal } from './Modal';
import { PhoneVerification } from './PhoneVerification';
import { CustomerPhoneRegistration } from './CustomerPhoneRegistration';
import { NotificationPanel } from './NotificationPanel';

type Props={client:ConnectedClient;apply:(s:ServerState,initial:boolean)=>void;reset:()=>void;children:ReactNode};
type Shop={id:number;name:string;status:string};
/** Keeps live-mode screens inaccessible until an authenticated snapshot arrives. */
export function ConnectedGate({client,apply,reset,children}:Props){
  if(!client.enabled)return <>{isNativeMobile()&&<div role="status" style={{padding:'.35rem .75rem',background:'var(--panel2)',borderBottom:'1px solid var(--line)',fontSize:'.75rem',textAlign:'center',color:'var(--mute)'}}>UI preview · Sample data only</div>}{children}</>;
  return <ActiveGate client={client} apply={apply} reset={reset}>{children}</ActiveGate>;
}
function ActiveGate({client,apply,reset,children}:Props){
  const toast=useToast();
  const {pathname}=useLocation();
  const [loadedPath,setLoadedPath]=useState('');
  const [signed,setSigned]=useState(client.signedIn);
  const [ready,setReady]=useState(false);
  const [register,setRegister]=useState(false);
  const [phoneRegistration,setPhoneRegistration]=useState(false);
  const [authPreview,setAuthPreview]=useState<'otp'|'reset'|null>(null);
  const [securityOpen,setSecurityOpen]=useState(false);
  const [notificationOpen,setNotificationOpen]=useState(false);
  const [busy,setBusy]=useState(false);
  const [status,setStatus]=useState('');
  const [error,setError]=useState(false);
  const [shops,setShops]=useState<Shop[]>([]);
  const [active,setActive]=useState<number|undefined>();
  const [newShop,setNewShop]=useState('');
  const [adding,setAdding]=useState(false);
  const [epoch,setEpoch]=useState(0);
  const [form,setForm]=useState({email:'',password:'',name:'',restaurant_name:''});
  const feedback=(message:string,failed:boolean)=>{setStatus(message);setError(failed);if(failed||message==='Saved to SwadConnect')toast(message);};
  useEffect(()=>{
    client.setHandlers((s,initial)=>{
      apply(s,initial);setLoadedPath(client.viewPath);setReady(true);setSigned(true);
      if(Array.isArray(s.restaurants))setShops(s.restaurants as Shop[]);
      if(typeof s.restaurantId==='number')setActive(s.restaurantId);
      if(initial)setEpoch(v=>v+1);
    },()=>{reset();setReady(false);setShops([]);setActive(undefined);setStatus('');},feedback,()=>{setSigned(client.signedIn);setReady(false);});
    let disposed=false,dirty=true,running=false,last=0;
    let lastErrorAt=0;
    let debounce:number|undefined;
    const tick=async()=>{
      if(disposed||running||!client.signedIn||client.busy)return;
      if(!dirty&&Date.now()-last<(document.visibilityState==='hidden'?120000:client.realtimeConnected?30000:5000))return;
      running=true;dirty=false;last=Date.now();
      try{await client.refresh();last=Date.now();if(!disposed&&client.signedIn&&!client.busy)setStatus(v=>v.startsWith('Connection lost')?'Connected':v);}
      catch(e){if(!disposed&&client.signedIn&&Date.now()-lastErrorAt>15000){lastErrorAt=Date.now();feedback('Connection lost — '+(e instanceof Error?e.message:'check the backend'),true);}}
      finally{running=false;}
    };
    const stopEvents=client.subscribeEvents(event=>{
      if(event!=='state_changed')return;
      dirty=true;
      if(debounce===undefined)debounce=window.setTimeout(()=>{debounce=undefined;void tick();},500+Math.random()*400);
    });
    const stopRealtime=client.startRealtime();
    void tick();
    const timer=window.setInterval(()=>void tick(),1000);
    return ()=>{disposed=true;clearInterval(timer);if(debounce!==undefined)clearTimeout(debounce);stopEvents();stopRealtime();};
  },[client,apply,reset]);
  useEffect(()=>{
    if(client.viewPath===pathname)return;
    client.setView(pathname);
    if(client.signedIn)void client.refresh(true).catch(e=>feedback(String(e),true));
  },[pathname,client]);
  const submit=async()=>{
    setBusy(true);setStatus('');setError(false);
    try{
      await client.authenticate(register?form:{email:form.email,password:form.password},register);
      setStatus('Connected to SwadConnect');setForm(v=>({...v,password:''}));
    }catch(e){feedback(e instanceof Error?e.message:'Unable to connect',true);}
    finally{setBusy(false);}
  };
  if(!signed||!ready)return <main className="connected-auth" style={{minHeight:'100dvh',display:'grid',placeItems:'center',padding:'1rem'}}>
    <section className="card" style={{width:'min(100%,30rem)',padding:'1.5rem',margin:0}}>
      <div className="lab">SwadConnect · {client.role}</div>
      <h1>{signed?'Connecting your account':register?'Create your account':'Sign in to SwadConnect'}</h1>
      {signed?<><p className="m">Loading your shared account from the backend.</p><button className="btn alt" onClick={()=>void client.refresh(true).catch(e=>feedback(String(e),true))}>Retry</button> <button className="btn alt" onClick={()=>void client.signOut()}>Sign out</button></>:<form style={{display:'grid',gap:'.8rem'}} onSubmit={e=>{e.preventDefault();void submit();}}>
        {register&&<label className="lab">Your name<input autoComplete="name" value={form.name} onChange={e=>setForm({...form,name:e.target.value})} required/></label>}
        {register&&client.role==='partner'&&<label className="lab">Restaurant name<input value={form.restaurant_name} onChange={e=>setForm({...form,restaurant_name:e.target.value})} required/></label>}
        <label className="lab">Email address<input type="email" autoComplete="email" value={form.email} onChange={e=>setForm({...form,email:e.target.value})} required/></label>
        <label className="lab">Password<input type="password" autoComplete={register?'new-password':'current-password'} minLength={8} maxLength={128} value={form.password} onChange={e=>setForm({...form,password:e.target.value})} required/></label>
        <button className="btn lg" disabled={busy} type="submit">{busy?'Connecting…':register?'Register':'Sign in'}</button>
        {client.role!=='admin'&&<button className="btn alt" type="button" onClick={()=>{setRegister(!register);setStatus('');}}>{register?'Already registered? Sign in':'Create an account'}</button>}
        {client.role==='admin'&&<p className="m">Admin accounts are created by the backend administrator.</p>}
      </form>}
      {!signed&&register&&client.role==='customer'&&<button className="btn alt" style={{marginTop:'.75rem',width:'100%'}} onClick={()=>setPhoneRegistration(true)}>Register with verified mobile</button>}
      {phoneRegistration&&client.role==='customer'&&!signed&&<Modal title="Register with verified mobile" closeLabel="Close" onClose={()=>setPhoneRegistration(false)}><CustomerPhoneRegistration client={client} onDone={()=>setPhoneRegistration(false)}/></Modal>}
      {!signed&&!register&&<div className="sc-feature-actions" style={{marginTop:'.75rem'}}><button className="btn alt sm" type="button" onClick={()=>setAuthPreview('otp')}>Sign in with OTP</button><button className="btn alt sm" type="button" onClick={()=>setAuthPreview('reset')}>Forgot password?</button></div>}
      {authPreview&&<Modal title={authPreview==='otp'?'Sign in with OTP':'Recover password'} closeLabel="Close" onClose={()=>setAuthPreview(null)}><PhoneVerification client={client} purpose={authPreview==='otp'?'login':'reset'} onDone={()=>setAuthPreview(null)}/></Modal>}
      {status&&<p role={error?'alert':'status'} style={{overflowWrap:'anywhere',color:error?'var(--bad)':'var(--mute)'}}>{status}</p>}
    </section>
  </main>;
  if(loadedPath!==pathname)return <main className="card" style={{margin:'1rem',padding:'1rem'}}><p role="status">Loading this screen…</p>{error&&<p role="alert">{status}</p>}<button className="btn alt" onClick={()=>void client.refresh(true).catch(e=>feedback(String(e),true))}>Retry</button> <button className="btn alt" onClick={()=>void client.signOut()}>Sign out</button></main>;
  return <>
    <div className="connected-bar" aria-label="Server connection" style={{display:'flex',flexWrap:'wrap',alignItems:'center',justifyContent:'space-between',gap:'.45rem',padding:'.45rem max(.75rem,env(safe-area-inset-left))',background:'var(--panel2)',borderBottom:'1px solid var(--line)',fontSize:'.8rem',overflowWrap:'anywhere'}}>
      <span role={error?'alert':'status'} style={{color:error?'var(--bad)':'var(--mute)'}}>{status||'Connected · automatic updates'}</span>
      <div className="sc-feature-actions"><button className="btn alt sm" onClick={()=>setSecurityOpen(true)}>Account security</button><button className="btn alt sm" onClick={()=>setNotificationOpen(true)}>Notifications</button></div>
      {client.role==='partner'&&<div style={{display:'flex',gap:'.4rem',alignItems:'center',flexWrap:'wrap',minWidth:0}}>
        <label>Restaurant <select aria-label="Select restaurant" value={active??''} style={{width:'auto',maxWidth:'100%'}} disabled={client.busy} onChange={e=>void client.chooseRestaurant(+e.target.value).catch(()=>{})}>{shops.map(r=><option key={r.id} value={r.id}>{r.name} ({r.status})</option>)}</select></label>
        <button type="button" className="btn alt sm" onClick={()=>setAdding(!adding)}>+ Add restaurant</button>
        {adding&&<form style={{display:'flex',flexWrap:'wrap',gap:'.3rem'}} onSubmit={async e=>{e.preventDefault();try{await client.command('createRestaurant',[newShop]);setAdding(false);setNewShop('');setEpoch(v=>v+1);}catch{}}}><input aria-label="New restaurant name" placeholder="Restaurant name" required value={newShop} onChange={e=>setNewShop(e.target.value)}/><button className="btn sm" type="submit" disabled={client.busy}>Register restaurant</button></form>}
      </div>}
    </div>
    {securityOpen&&<Modal title="Account security" closeLabel="Close" onClose={()=>setSecurityOpen(false)}><PhoneVerification client={client} purpose="enroll" onDone={()=>setSecurityOpen(false)}/></Modal>}
    {notificationOpen&&<Modal title="Notifications" closeLabel="Close" onClose={()=>setNotificationOpen(false)}><NotificationPanel client={client}/></Modal>}
    {/* Legacy prototype toasts cannot claim a server mutation succeeded while it is pending. */}
    <ToastContext.Provider value={m=>{if(!client.busy)toast(m);}}>
      <div key={epoch}>{children}</div>
    </ToastContext.Provider>
  </>;
}
