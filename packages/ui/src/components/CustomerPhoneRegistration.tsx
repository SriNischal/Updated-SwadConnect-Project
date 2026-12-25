import {useState} from 'react';
import type {ConnectedClient} from '@swad/shared';
import {useIntegrationStatus} from './IntegrationStatus';
export function CustomerPhoneRegistration({client,onDone}:{client:ConnectedClient;onDone:()=>void}){
 const config=useIntegrationStatus(client);
 const [phone,setPhone]=useState(''),[name,setName]=useState(''),[email,setEmail]=useState(''),[password,setPassword]=useState(''),[code,setCode]=useState('');
 const [challenge,setChallenge]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState('');
 async function start(){
  if(busy)return;setBusy(true);setError('');
  try{const v=await client.request<{challenge_id:string;message:string}>('/auth/customer-registration/start',{phone});setChallenge(v.challenge_id);setMessage(v.message);}
  catch(e){setError(e instanceof Error?e.message:'Verification unavailable');}finally{setBusy(false);}
 }
 async function verify(){
  if(busy)return;setBusy(true);setError('');
  try{const v=await client.request<{access_token:string}>('/auth/customer-registration/verify',{challenge_id:challenge,code,name,email,password});setPassword('');setCode('');await client.acceptSession(v.access_token);onDone();}
  catch(e){setError(e instanceof Error?e.message:'Registration unavailable');}finally{setBusy(false);}
 }
 return <div className="sc-feature-panel"><p className="m">Verify your mobile to activate OTP sign-in and password recovery. An email and password provide an alternative sign-in method.</p>
 {!config?.otp&&<p className="sc-feature-notice">SMS verification is not configured. Use email registration for local testing.</p>}
 {!challenge?<form className="sc-feature-form" onSubmit={e=>{e.preventDefault();void start();}}>
 <label className="sc-feature-field">Mobile number<input type="tel" value={phone} onChange={e=>setPhone(e.target.value)} autoComplete="tel" required maxLength={20} placeholder="+91"/></label>
 <button className="btn" type="submit" disabled={busy||!config?.otp}>{busy?'Requesting…':'Request OTP'}</button>
 </form>:<form className="sc-feature-form" onSubmit={e=>{e.preventDefault();void verify();}}>
 <label className="sc-feature-field">Your name<input value={name} onChange={e=>setName(e.target.value)} autoComplete="name" required maxLength={100}/></label>
 <label className="sc-feature-field">Email address<input value={email} onChange={e=>setEmail(e.target.value)} type="email" autoComplete="email" required maxLength={254}/></label>
 <label className="sc-feature-field">Password<input value={password} onChange={e=>setPassword(e.target.value)} type="password" autoComplete="new-password" minLength={8} maxLength={128} required/></label>
 <label className="sc-feature-field">Verification code<input value={code} onChange={e=>setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{4,10}" maxLength={10} required/></label>
 <div className="sc-feature-actions sc-feature-full"><button className="btn" type="submit" disabled={busy}>{busy?'Verifying…':'Verify & register'}</button><button className="btn alt" type="button" disabled={busy} onClick={()=>{setChallenge('');setCode('');setPassword('');setMessage('');}}>Use another number</button></div>
 </form>}
 {message&&<p role="status">{message}</p>}{error&&<p role="alert" className="sc-feature-error">{error}</p>}
 </div>;
}
