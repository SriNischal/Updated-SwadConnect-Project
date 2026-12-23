import { useEffect, useState } from 'react';
import type { ConnectedClient } from '@swad/shared';
export type IntegrationStatus={payments:boolean;otp:boolean;routes:boolean;push:boolean;firebase?:Record<string,string>|null;vapidKey?:string|null};
export function useIntegrationStatus(client:ConnectedClient){
 const [value,setValue]=useState<IntegrationStatus|null>(null);
 useEffect(()=>{if(!client.enabled)return;let active=true;client.request<IntegrationStatus>('/integrations/status').then(v=>{if(active)setValue(v);}).catch(()=>{if(active)setValue(null);});return()=>{active=false;};},[client]);
 return value;
}
export function IntegrationStatusPanel({client}:{client:ConnectedClient}){
 const status=useIntegrationStatus(client);
 return <section className="sc-feature-panel"><h2>Provider configuration</h2><p className="sc-feature-muted">Configuration detection is not a live provider health test. Secrets are never displayed.</p>
 {client.enabled&&status?<dl className="sc-feature-summary">{([['Online payments','payments'],['Phone verification','otp'],['Google Routes','routes'],['Web push','push']] as const).map(([title,key])=><div key={key}><dt>{title}</dt><dd>{status[key]?'Configured':'Not configured'}</dd></div>)}</dl>:<p>Provider status {client.enabled?'unavailable':'available in connected mode'}.</p>}</section>;
}
