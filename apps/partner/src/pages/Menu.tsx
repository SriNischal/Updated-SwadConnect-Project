import { Link } from 'react-router-dom';
import { useRef, useState, type ChangeEvent } from 'react';
import { Badge, Empty, Modal, Switch, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { SNOOZE } from '../data/constants';
import { usePartner } from '../store/usePartnerStore';
import type { Dish } from '../types';
import { DishModal } from './menu/DishModal';
import { parseMenuCsv } from './menu/csv';
import { PartnerHeading, PartnerSearch, PartnerSection } from '../components/PartnerUI';
import { PartnerIcon } from '../components/PartnerIcon';

const NEW_DISH: Dish={id:0,n:'',price:0,prep:15,sec:'',veg:true,best:false,on:true};
export default function Menu(){
  const s=usePartner();const toast=useToast();const file=useRef<HTMLInputElement>(null);
  const [section,setSection]=useState('');const [sectionError,setSectionError]=useState('');
  const [editing,setEditing]=useState<Dish|null>(null);const [snoozeId,setSnoozeId]=useState<number|null>(null);
  const [query,setQuery]=useState('');const [group,setGroup]=useState('*');const [stock,setStock]=useState('all');
  const [importOpen,setImportOpen]=useState(false);const [imported,setImported]=useState<Omit<Dish,'id'>[]>([]);const [importName,setImportName]=useState('');const [importError,setImportError]=useState('');
  const [remove,setRemove]=useState<{kind:'dish';dish:Dish}|{kind:'section';name:string}|null>(null);
  const soldOut=s.dishes.filter(d=>!d.on).length;
  const onImport=(e:ChangeEvent<HTMLInputElement>)=>{
    const f=e.target.files?.[0];if(!f)return;
    setImportName(f.name);setImportOpen(true);setImported([]);setImportError('');
    const r=new FileReader();
    r.onload=()=>{const rows=parseMenuCsv(String(r.result));setImported(rows);if(!rows.length)setImportError('No dishes found. Use columns: name, price, prep, section, veg.');};
    r.onerror=()=>setImportError('Could not read this file. Choose another CSV.');
    r.readAsText(f);e.target.value='';
  };
  const q=query.trim().toLowerCase();
  const matches=(d:Dish)=>(stock==='all'||(stock==='in'?d.on:!d.on))&&`${d.n} ${d.desc??''} ${d.sec}`.toLowerCase().includes(q);
  const groups=['',...s.sections].filter(sec=>group==='*'||sec===group);
  const filtered=s.dishes.filter(d=>(group==='*'||d.sec===group)&&matches(d));
  const download=()=>{
    const url=URL.createObjectURL(new Blob(['name,price,prep,section,veg\nPaneer tikka,180,15,Starters,yes\nChicken biryani,250,20,Biryani,no\n'],{type:'text/csv'}));
    const a=document.createElement('a');a.href=url;a.download='swadconnect-menu-template.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <>
    <PartnerHeading title="Menu" description={`${s.dishes.length} dishes · ${soldOut} sold out`}>
      <button className="btn alt" onClick={()=>file.current?.click()}><PartnerIcon name="upload"/> Import from file</button>
      <input type="file" ref={file} aria-label="Import menu CSV" accept=".csv,text/csv" hidden onChange={onImport}/>
      <button className="btn" onClick={()=>setEditing({...NEW_DISH,sec:group==='*'?'':group})}><PartnerIcon name="plus"/> Add dish</button>
    <Link className="btn alt sm" to="/tools/inventory">Inventory</Link><Link className="btn alt sm" to="/tools/customizations">Menu options</Link></PartnerHeading>
    <section className="card partner-panel">
      <PartnerSection title="Manage menu" icon="menu" actions={<button className="link" onClick={download}><PartnerIcon name="download"/> CSV template</button>}/>
      <div className="partner-filter-fields menu-filters">
        <PartnerSearch label="Search dishes" value={query} onChange={setQuery} placeholder="Search dishes"/>
        <label><span className="lab">Section</span><select aria-label="Filter section" value={group} onChange={e=>setGroup(e.target.value)}><option value="*">All sections</option><option value="">Not in a section</option>{s.sections.map(sec=><option key={sec}>{sec}</option>)}</select></label>
        <label><span className="lab">Availability</span><select aria-label="Filter availability" value={stock} onChange={e=>setStock(e.target.value)}><option value="all">All dishes</option><option value="in">In stock</option><option value="out">Sold out</option></select></label>
      </div>
      <form className="partner-add-section" onSubmit={e=>{e.preventDefault();if(!section.trim()){setSectionError('Enter a section name');return;}s.addSection(section.trim());setSection('');setSectionError('');setGroup('*');}}>
        <label><span className="lab">New section</span><input placeholder="e.g. Biryani" aria-label="New section" value={section} aria-invalid={!!sectionError} aria-describedby={sectionError?'section-error':undefined} onChange={e=>{setSection(e.target.value);setSectionError('');}}/></label><button className="btn alt" type="submit"><PartnerIcon name="plus"/> Add section</button>
        {sectionError&&<p className="partner-field-error" role="alert" id="section-error">{sectionError}</p>}
      </form>
    </section>
    <p className="partner-list-summary" role="status">{filtered.length} of {s.dishes.length} dishes</p>
    {groups.map(sec=>{
      const dishes=s.dishes.filter(d=>d.sec===sec&&matches(d));
      if(!dishes.length&&!sec)return null;
      if((q||stock!=='all')&&!dishes.length)return null;
      return <section className="card partner-panel partner-menu-section" key={sec||'_none'}>
        <PartnerSection title={sec||'Not in a section'} actions={<><Badge tone="mute">{dishes.length}</Badge>{sec&&<button className="link" onClick={()=>setRemove({kind:'section',name:sec})}>Remove section</button>}</>}/>
        {dishes.length?<div className="partner-dish-grid">{dishes.map(d=><article className="partner-dish-card" aria-label={d.n} key={d.id}>
          <div className="partner-dish-info">
            {d.img?<img src={d.img} alt={d.n} loading="lazy" className="partner-dish-photo"/>:<span className="partner-dish-placeholder" aria-hidden="true"><PartnerIcon name="menu"/></span>}
            <div className="partner-dish-title"><div className="partner-dish-name"><span className={`dot ${d.veg?'veg':'nv'}`} title={d.veg?'Vegetarian':'Non-vegetarian'} aria-hidden="true"/><b>{d.n}</b></div><div className="partner-dish-badges"><Badge tone={d.veg?'ok':'mute'}>{d.veg?'Veg':'Non-veg'}</Badge>{d.best&&<Badge tone="warn">Bestseller</Badge>}</div><strong className="partner-dish-price">{inr(d.price)}</strong><span className="m">{d.prep} min prep</span></div>
          </div>
          {d.desc&&<p className="m partner-dish-desc">{d.desc}</p>}
          {(d.from&&d.to||d.variants||d.addons)&&<p className="m partner-dish-meta">{[d.from&&d.to?`Served ${d.from}–${d.to}`:null,d.variants?`${d.variants.split('\n').length} sizes`:null,d.addons?`${d.addons.split('\n').length} add-ons`:null].filter(Boolean).join(' · ')}</p>}
          <div className="partner-stock-row"><div><b>{d.on?'In stock':'Sold out'}</b>{!d.on&&d.until&&<span className="m">{d.until}</span>}</div><Switch checked={d.on} label={`In stock: ${d.n}`} onChange={()=>d.on?setSnoozeId(d.id):s.restockDish(d.id)}/></div>
          <div className="partner-dish-actions"><button className="btn alt" aria-label={`Edit ${d.n}`} onClick={()=>setEditing({...d})}><PartnerIcon name="edit"/> Edit</button><button className="btn bad" aria-label={`Delete ${d.n}`} onClick={()=>setRemove({kind:'dish',dish:d})}><PartnerIcon name="trash"/> Delete</button></div>
        </article>)}</div>:<Empty>No dishes yet.</Empty>}
      </section>;
    })}
    {!filtered.length&&(q||stock!=='all'||!s.dishes.length)&&<Empty>{s.dishes.length?'No matching dishes.':'Add your first dish or import a CSV menu.'}</Empty>}
    {editing&&<DishModal dish={editing} sections={s.sections} onClose={()=>setEditing(null)} onSave={d=>{s.saveDish(d);setEditing(null);toast('Dish saved');}}/>}
    {snoozeId!==null&&<Modal title="Mark sold out" onClose={()=>setSnoozeId(null)}><p className="m">When will it be back?</p><div className="partner-option-list">{SNOOZE.map(([v,l])=><button key={v} className="btn alt" onClick={()=>{const d=s.dishes.find(x=>x.id===snoozeId);s.snoozeDish(snoozeId,v);setSnoozeId(null);toast(`${d?.n??'Dish'} marked sold out`);}}>{l}</button>)}</div></Modal>}
    {importOpen&&<Modal title="Review menu import" onClose={()=>setImportOpen(false)} actions={<button className="btn" disabled={!imported.length} onClick={()=>{s.importDishes(imported);setImportOpen(false);setGroup('*');setStock('all');setQuery('');toast(`${imported.length} dishes imported`);}}>Import {imported.length} dishes</button>}>
      <p className="m partner-wrap-text">{importName}</p><p>New dishes will be added to your menu. Existing dishes are not replaced.</p>
      {importError?<p className="partner-field-error" role="alert">{importError}</p>:<div className="partner-import-preview">{imported.slice(0,10).map((d,i)=><div key={i}><b>{d.n}</b><span>{inr(d.price)} · {d.sec||'No section'}</span></div>)}{imported.length>10&&<p className="m">And {imported.length-10} more dishes</p>}</div>}
    </Modal>}
    {remove&&<Modal title={remove.kind==='dish'?'Delete dish?':'Remove section?'} onClose={()=>setRemove(null)} actions={<button className="btn bad" onClick={()=>{if(remove.kind==='dish'){s.deleteDish(remove.dish.id);toast('Dish deleted');}else{s.removeSection(remove.name);if(group===remove.name)setGroup('*');}setRemove(null);}}>{remove.kind==='dish'?'Delete dish':'Remove section'}</button>}>
      <p>{remove.kind==='dish'?`Delete ${remove.dish.n} from your menu?`:`Remove ${remove.name}? Its dishes will move to Not in a section.`}</p>
    </Modal>}
  </>;
}
