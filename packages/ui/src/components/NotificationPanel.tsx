import { useState,useEffect } from 'react';
import type { ConnectedClient } from '@swad/shared';
import { useIntegrationStatus } from './IntegrationStatus';

type InboxItem={id:number;title:string;body:string;at:number;read:boolean};
type FirebaseMessaging={getToken:(o:{vapidKey:string;serviceWorkerRegistration:ServiceWorkerRegistration})=>Promise<string>;deleteToken:()=>Promise<boolean>;onMessage:(cb:()=>void)=>()=>void};
type FirebaseGlobal={apps:{name:string}[];initializeApp:(config:Record<string,string>,name?:string)=>{messaging:()=>FirebaseMessaging};app:(name?:string)=>{messaging:()=>FirebaseMessaging}};
let firebaseLoader:Promise<FirebaseGlobal>|null=null;
function script(url:string){return new Promise<void>((resolve,reject)=>{const s=document.createElement('script');s.async=true;s.src=url;s.onload=()=>resolve();s.onerror=()=>{s.remove();reject(new Error('Firebase client SDK could not load'));};document.head.append(s);});}
function firebase(){
 if(!firebaseLoader)firebaseLoader=(async()=>{
 const w=window as Window&{firebase?:FirebaseGlobal};
 if(!w.firebase)await script('https://www.gstatic.com/firebasejs/10.13.2/firebase-app-compat.js');
 await script('https://www.gstatic.com/firebasejs/10.13.2/firebase-messaging-compat.js');
 if(!w.firebase)throw new Error('Firebase unavailable');return w.firebase;
 })().catch(e=>{firebaseLoader=null;throw e;});
 return firebaseLoader;
}
export function NotificationPanel({client}:{client:ConnectedClient}){
 const config=useIntegrationStatus(client);const [items,setItems]=useState<InboxItem[]>([]);const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
 const tokenKey='swad_push_'+client.role;
 const [enabled,setEnabled]=useState(()=>typeof sessionStorage!=='undefined'&&!!sessionStorage.getItem(tokenKey));
 async function refresh(){try{setItems(await client.request<InboxItem[]>('/notifications'));setError('');}catch(e){setError(e instanceof Error?e.message:'Unable to load notifications');}}
 useEffect(()=>{if(client.enabled){void refresh();const t=window.setInterval(()=>void refresh(),5000);return()=>clearInterval(t);}},[client]);
 async function enable(){
  if(!config?.push||!config.firebase||!config.vapidKey)return;setBusy(true);setError('');
  try{
   if(!('Notification' in window)||!('serviceWorker' in navigator)||!window.isSecureContext)throw new Error('Push requires a supported secure browser (HTTPS or localhost).');
   const permission=await Notification.requestPermission();if(permission!=='granted')throw new Error('Notification permission not granted.');
   const swURL=new URL(client.apiBase+'/notifications/firebase-sw.js',window.location.origin);if(swURL.origin!==window.location.origin)throw new Error('Push requires the API to be served through the same origin.');
   const registration=await navigator.serviceWorker.register(swURL.href,{scope:'/swad-push/'});
   if(!registration.active){const worker=registration.installing??registration.waiting;if(worker)await new Promise<void>((resolve,reject)=>{const timeout=window.setTimeout(()=>reject(new Error('Notification service worker did not activate')),15000);const check=()=>{if(worker.state==='activated'){clearTimeout(timeout);worker.removeEventListener('statechange',check);resolve();}else if(worker.state==='redundant'){clearTimeout(timeout);reject(new Error('Notification worker failed'));}};worker.addEventListener('statechange',check);check();});}
   const f=await firebase();const name='swad-push';const app=f.apps.some(x=>x.name===name)?f.app(name):f.initializeApp(config.firebase,name);const messaging=app.messaging();
   const token=await messaging.getToken({vapidKey:config.vapidKey,serviceWorkerRegistration:registration});if(!token)throw new Error('Could not register device');
   await client.request('/notifications/devices',{token});sessionStorage.setItem(tokenKey,token);setEnabled(true);setMessage('Push notifications enabled for this session.');
  }catch(e){setError(e instanceof Error?e.message:'Push registration failed');}finally{setBusy(false);}
 }
 async function disable(){setBusy(true);setError('');try{const token=sessionStorage.getItem(tokenKey);if(token)await client.request('/notifications/devices/remove',{token});sessionStorage.removeItem(tokenKey);setEnabled(false);setMessage('Push disabled for this session.');}catch(e){setError(e instanceof Error?e.message:'Unable to disable push');}finally{setBusy(false);}}
 return <section className="sc-feature-panel"><div className="head"><h2>Notification inbox</h2><button className="btn alt sm" onClick={()=>void client.request('/notifications/read',{}).then(refresh).catch(e=>setError(e.message))}>Mark all read</button></div>
 <div className="sc-feature-notice"><strong>{enabled?'Push registered':config?.push?'Push is available':'In-app notifications enabled'}</strong><span>{config?.push?'Enable browser alerts if you want them. Push messages contain only a generic update notice.':'Firebase credentials and the notification worker are required for browser push.'}</span><button className="btn alt" disabled={busy||(!enabled&&!config?.push)} onClick={()=>void(enabled?disable():enable())}>{busy?'Working…':enabled?'Disable push':'Enable push'}</button></div>
 {message&&<p role="status">{message}</p>}{error&&<p role="alert" className="sc-feature-error">{error}</p>}
 {items.length?items.map(n=><article key={n.id} className="sc-feature-panel"><div className="head"><b>{n.title}</b>{!n.read&&<span className="tag">Unread</span>}</div><p>{n.body}</p><small>{new Date(n.at).toLocaleString()}</small></article>):<p className="m">No messages yet.</p>}</section>;
}
