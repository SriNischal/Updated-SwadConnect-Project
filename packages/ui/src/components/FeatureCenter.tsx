import { useEffect, useState, useRef, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Modal } from './Modal';
import type { ConnectedClient } from '@swad/shared';
import { FeatureHistory, type WorkflowRecord } from './WorkflowReview';

export type PreviewField = {
  key: string; label: string; type?: 'text'|'number'|'date'|'time'|'select'|'textarea'|'checkbox';
  options?: string[]; initial?: string; min?: number|string; max?: number; step?: number;
  required?: boolean; placeholder?: string; help?: string;
};
export type FeatureModule = {
  id: string; title: string; category: string; description: string; icon: string;
  dependency?: string; fields?: PreviewField[]; formTitle?: string;
  links?: { to: string; label: string }[];
  metrics?: {label:string;value:string|number}[];
  records?: {title:string; columns:string[]; rows:(string|number)[][]; exportName?:string; empty?:string};
  checklist?: string[];
  notice?: string;
  extra?: ReactNode;
  validate?: (values:Record<string,string>)=>string|undefined;
};

function csvCell(value:string|number) {
  let text=String(value);
  if(typeof value==='string' && /^[\s]*[=+\-@\t\r\n]/.test(text)) text="'"+text;
  return '"'+text.replace(/"/g,'""')+'"';
}
function downloadCsv(name:string, columns:string[], rows:(string|number)[][]) {
  const blob = new Blob(['\uFEFF'+[columns,...rows].map(row=>row.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');a.href=url;a.download=name+'.csv';document.body.appendChild(a);a.click();a.remove();
  window.setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function Records({records}:{records:NonNullable<FeatureModule['records']>}) {
  const [query,setQuery]=useState('');
  const rows=records.rows.filter(row=>row.some(v=>String(v).toLowerCase().includes(query.trim().toLowerCase())));
  return <section className="sc-feature-panel">
    <div className="sc-feature-section-head"><div><h2>{records.title}</h2><p>{rows.length} of {records.rows.length} records in current app data</p></div>{records.exportName&&<button className="btn alt" disabled={!rows.length} onClick={()=>downloadCsv(records.exportName!,records.columns,rows)}>Export CSV</button>}</div>
    {records.rows.length>5&&<label className="sc-feature-field">Filter records<input type="search" value={query} placeholder="Filter by a displayed value" onChange={e=>setQuery(e.target.value)}/></label>}
    {rows.length?<div className="sc-feature-table-wrap"><table className="sc-feature-table"><thead><tr>{records.columns.map(c=><th key={c} scope="col">{c}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={i}>{row.map((value,j)=><td key={j} data-label={records.columns[j]}>{value}</td>)}</tr>)}</tbody></table></div>:<div className="sc-feature-empty">{query?'No matching records.':records.empty??'No records available yet.'}</div>}
  </section>;
}

function PreviewForm({module,client,direct,onSaved,saved}:{module:FeatureModule;client?:ConnectedClient;direct:boolean;onSaved:()=>void;saved?:Record<string,unknown>}) {
  const fields=module.fields??[];
  const initial=()=>Object.fromEntries(fields.map(f=>[f.key,f.initial??(f.type==='checkbox'?'false':'')]));
  const [values,setValues]=useState<Record<string,string>>(()=>({...initial(),...Object.fromEntries(Object.entries(saved??{}).map(([k,v])=>[k,String(v)]))}));
  const [review,setReview]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [result,setResult]=useState<WorkflowRecord|null>(null);
  const live=!!client?.enabled;
  const submission=useRef('');
  async function submit(){
    if(!client||busy)return;setBusy(true);setError('');
    submission.current ||= globalThis.crypto?.randomUUID?.()??String(Date.now())+Math.random();
    try{const record=await client.request<WorkflowRecord>('/'+client.role+'/features/'+module.id,{values,restaurant_id:client.selectedRestaurant,request_key:submission.current});setResult(record);setReview(false);onSaved();void client.refresh(true).catch(()=>{});submission.current='';}
    catch(e){setError(e instanceof Error?e.message:'Unable to save');}
    finally{setBusy(false);}
  }
  function change(key:string,value:string){submission.current='';setResult(null);setValues(v=>({...v,[key]:value}));setReview(false);setError('');}
  return <section className="sc-feature-panel">
    <div className="sc-feature-section-head"><div><h2>{module.formTitle??(live?(direct?'Manage settings':'Submit request'):'Configure preview')}</h2><p>{live?(direct?'Review your values before saving.':'Submit a request for administrative review. This does not execute a pending service.'):'Try this workflow using sample values. Nothing is sent or saved to the server.'}</p></div></div>
    <form onSubmit={e=>{e.preventDefault();if(fields.some(f=>f.required&&f.type!=='checkbox'&&!values[f.key]?.trim())){setError('Complete all required fields.');return;}const message=module.validate?.(values);if(message){setError(message);return;}setError('');setReview(true);}}>
      <div className="sc-feature-form">
      {fields.map(f=>{
        const id='feature-'+module.id+'-'+f.key;
        const value=values[f.key]??'';
        return <div className={'sc-feature-field'+(f.type==='textarea'||f.type==='checkbox'?' sc-feature-full':'')} key={f.key}>
          {f.type==='checkbox'?<label className="sc-feature-checkbox"><input id={id} type="checkbox" checked={value==='true'} onChange={e=>change(f.key,String(e.target.checked))} required={f.required}/><span>{f.label}</span></label>:<>
            <label htmlFor={id}>{f.label}{f.required?' *':''}</label>
            {f.type==='select'?<select id={id} required={f.required} value={value} aria-describedby={f.help?id+'-help':undefined} onChange={e=>change(f.key,e.target.value)}><option value="">Select an option</option>{f.options?.map(o=><option key={o}>{o}</option>)}</select>:f.type==='textarea'?<textarea id={id} rows={3} maxLength={500} value={value} placeholder={f.placeholder} required={f.required} aria-describedby={f.help?id+'-help':undefined} onChange={e=>change(f.key,e.target.value)}/>:<input id={id} type={f.type??'text'} value={value} placeholder={f.placeholder} required={f.required} min={f.min} max={f.max} step={f.step} maxLength={f.type==='text'||!f.type?160:undefined} aria-describedby={f.help?id+'-help':undefined} onChange={e=>change(f.key,e.target.value)}/>}
          </>}{f.help&&<small id={id+'-help'}>{f.help}</small>}
        </div>;
      })}
      </div>
      {error&&<p role="alert" className="sc-feature-error">{error}</p>}
      {result&&<p className="sc-feature-notice" role="status"><strong>#{result.id} · {result.status}</strong><span>{result.note}</span></p>}
      <div className="sc-feature-actions"><button className="btn" type="submit" disabled={busy}>{live?'Review and continue':'Review draft'}</button><button className="btn alt" type="button" onClick={()=>{submission.current='';setResult(null);setValues(initial());setReview(false);setError('');}}>Reset</button></div>
    </form>
    {review&&<Modal title={live?"Review submission":"Review UI draft"} closeLabel="Back to edit" onClose={()=>{if(!busy)setReview(false);}} actions={live?<button className="btn" disabled={busy} onClick={()=>void submit()}>{busy?"Saving…":direct?"Confirm and save":"Submit request"}</button>:undefined}>
      <p className="sc-feature-muted">{live?(direct?"Confirm these values. Only supported settings will be applied.":"This creates a durable request, not a payment, booking, invitation, verification or permission change."):"Preview only. This does not create a request, authorize a payment, change permissions or update an account."}</p>{error&&<p role="alert" className="sc-feature-error">{error}</p>}
      <dl className="sc-feature-summary">{fields.map(f=><div key={f.key}><dt>{f.label}</dt><dd>{f.type==='checkbox'?(values[f.key]==='true'?'Yes':'No'):(values[f.key]||'Not specified')}</dd></div>)}</dl>
      {module.dependency&&<p className="sc-feature-notice">Remaining integration: {module.dependency}</p>}
    </Modal>}
  </section>;
}

export function FeatureCenter({title,description,base,modules,renderIcon,homeLinks=[],client}:{title:string;description:string;base:string;modules:FeatureModule[];renderIcon:(icon:string)=>ReactNode;homeLinks?:{to:string;label:string}[];client?:ConnectedClient}) {
  const {module:moduleId}=useParams<{module?:string}>();
  const selected=modules.find(m=>m.id===moduleId);
  const categories=[...new Set(modules.map(m=>m.category))];
  const [category,setCategory]=useState('All');
  const [contract,setContract]=useState<{modules:string[];direct:string[];preferences:Record<string,Record<string,unknown>>}|null>(null);
  const [historyVersion,setHistoryVersion]=useState(0);
  const scope=client?.selectedRestaurant;
  const live=!!client?.enabled;
  useEffect(()=>{if(!client?.enabled)return;let active=true;const q=scope?'?restaurant_id='+scope:'';client.request<typeof contract>('/'+client.role+'/features'+q).then(v=>{if(active)setContract(v);}).catch(()=>{if(active)setContract(null);});return()=>{active=false;};},[client,scope,historyVersion]);
  const formLive=live&&!!selected?.fields?.length;
  const direct=!!selected&&!!contract?.direct.includes(selected.id);
  if(moduleId&&!selected) return <section className="sc-feature-page"><h1>Feature not found</h1><Link className="btn alt" to={base}>View all tools</Link></section>;
  if(selected)return <div className="sc-feature-page" key={selected.id}>
    <Link className="sc-feature-back" to={base}>‹ {title}</Link>
    <header className="sc-feature-heading"><div className="sc-feature-icon">{renderIcon(selected.icon)}</div><div><h1>{selected.title}</h1><p>{selected.description}</p></div></header>
    {selected.dependency&&<div className="sc-feature-notice" role="note"><strong>{formLive?(direct?"Connected settings":"Connected request · further integration pending"):live?"Integration status":"Preview · integration pending"}</strong><span>{selected.dependency}. Existing connected actions remain available from their original screens.</span></div>}
    {selected.metrics?.length?<section className="sc-feature-metrics" aria-label="Overview">{selected.metrics.map(m=><div key={m.label} className="sc-feature-panel"><span>{m.label}</span><strong>{m.value}</strong></div>)}</section>:null}
    {selected.notice&&<p className="sc-feature-notice">{selected.notice}</p>}
    {selected.records&&<Records key={selected.id+'-records'} records={selected.records}/>}
    {selected.extra}
    {selected.fields?.length?<PreviewForm key={selected.id+'-form'+String(scope)+String(!!contract)} module={selected} client={client} direct={direct} onSaved={()=>setHistoryVersion(v=>v+1)} saved={contract?.preferences[selected.id]}/>:null}
    {formLive&&client&&<FeatureHistory client={client} module={selected.id} version={historyVersion}/>}
    {selected.checklist?.length?<section className="sc-feature-panel"><h2>Workflow</h2><ol className="sc-feature-steps">{selected.checklist.map(step=><li key={step}>{step}</li>)}</ol></section>:null}
    {!!selected.links?.length&&<section className="sc-feature-panel"><h2>Related actions</h2><div className="sc-feature-actions">{selected.links.map(link=><Link key={link.to} className="btn alt" to={link.to}>{link.label}</Link>)}</div></section>}
  </div>;
  return <div className="sc-feature-page">
    <header className="sc-feature-heading"><div><h1>{title}</h1><p>{description}</p></div></header>
    {!!homeLinks.length&&<div className="sc-feature-actions">{homeLinks.map(l=><Link className="btn alt" to={l.to} key={l.to}>{l.label}</Link>)}</div>}
    <div className="sc-feature-filters" role="group" aria-label="Tool categories">{['All',...categories].map(c=><button type="button" key={c} aria-pressed={category===c} onClick={()=>setCategory(c)}>{c}</button>)}</div>
    {categories.filter(c=>category==='All'||category===c).map(c=><section key={c} className="sc-feature-group"><h2>{c}</h2><div className="sc-feature-grid">{modules.filter(m=>m.category===c).map(m=><Link key={m.id} to={base+'/'+m.id} className="sc-feature-tile"><span className="sc-feature-icon">{renderIcon(m.icon)}</span><span className="sc-feature-tile-copy"><strong>{m.title}</strong><span>{m.description}</span>{m.dependency&&<small>{live&&m.fields?.length?(contract?.direct.includes(m.id)?"Connected settings":"Submit request"):"Integration pending"}</small>}</span><span className="sc-feature-chevron" aria-hidden="true">›</span></Link>)}</div></section>)}
  </div>;
}
