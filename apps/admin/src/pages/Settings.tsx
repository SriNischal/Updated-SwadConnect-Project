import { Link } from 'react-router-dom';
import { CONNECTED, connected } from '../services/connected';
import { useState } from 'react';
import { Badge, Empty, Modal, useToast } from '@swad/ui';
import { ago, inr } from '@swad/shared';
import { useAdmin } from '../store/useAdminStore';
import type { NumericSetting } from '../types';
import { Table } from '../components/Table';
import { AdminIcon } from '../components/AdminIcon';
import { Identity, PageHeader } from '../components/AdminUI';

const PRICING: [NumericSetting, string][] = [
  ['comm', 'Default commission (%)'],
  ['gst', 'GST on commission (%)'],
  ['fee', 'Platform fee (₹)'],
  ['minOrder', 'Minimum order (₹)'],
  ['radius', 'Delivery radius (km)'],
];
const RATE: [NumericSetting, string][] = [
  ['base', 'Base pay (₹)'],
  ['perkm', 'Per km after 2 km (₹)'],
  ['peak', 'Peak bonus (₹)'],
];

export default function Settings() {
  const s = useAdmin();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [nameError,setNameError]=useState('');
  const [role, setRole] = useState('Operations');

  const num = ([k, label]: [NumericSetting, string]) => (
    <div className="f h4" key={k}>
      <label className="lab" htmlFor={`s_${k}`}>
        {label}
      </label>
      <input id={`s_${k}`} type="number" value={s.set[k]} onChange={(e) => s.setSetting(k, +e.target.value || 0)} />
    </div>
  );

  return (
    <>
      <PageHeader title="Settings" description="Manage pricing, service areas, team access and the audit log."/>
    <div className="sc-feature-actions" style={{marginBottom:"var(--space)"}}><Link className="btn alt sm" to="/tools/roles">Permissions</Link><Link className="btn alt sm" to="/tools/integrations">Integrations</Link></div>
      <div className="admin-settings-grid">
        <section className="card settings-panel">
          <div className="admin-section-heading"><div><h2>Pricing</h2><p className="m">Platform fees and order limits.</p></div><span className="section-icon"><AdminIcon name="money"/></span></div>
          <div className="form settings-form">{PRICING.map(num)}</div>
        </section>
        <section className="card settings-panel">
          <div className="admin-section-heading"><div><h2>Rider rate card</h2><p className="m">Base pay and delivery incentives.</p></div><span className="section-icon"><AdminIcon name="riders"/></span></div>
          <div className="form settings-form">{RATE.map(num)}</div>
          <div className="rate-details"><div className="rate-detail"><span className="lab">Peak hours</span><b>{s.set.peakFrom} – {s.set.peakTo}</b></div><div className="rate-detail"><span className="lab">Bonus slabs</span>{s.set.slabs.map(([n,b])=><span key={n}>{n} deliveries · <b>{inr(b)}</b></span>)}</div></div>
        </section>
      </div>
      <section className="card settings-panel">
        <div className="admin-section-heading"><div><h2>Service areas</h2><p className="m">Toggle availability for each area.</p></div><Badge tone="ok">{Object.values(s.set.zones).filter(Boolean).length} open</Badge></div>
        <div className="zone-grid">
          {Object.entries(s.set.zones).map(([z,on])=><button key={z} type="button" className={`zone-toggle${on?' zone-on':''}`} aria-pressed={on} onClick={()=>s.toggleZone(z)}>
            <span className="zone-label">{z}<small>{on?'Open':'Closed'}</small></span><span className="zone-switch" aria-hidden="true"><span/></span>
          </button>)}
        </div>
      </section>
      <div className="settings-save"><button className="btn" onClick={()=>{s.saveSettings();toast('Settings saved');}}><AdminIcon name="check"/> Save settings</button></div>
      <div className="admin-settings-grid">
        <section className="card settings-panel">
          <div className="admin-section-heading">
            <h2>Admin team</h2>
            <button disabled={CONNECTED} className="btn alt sm" onClick={()=>{setNameError('');setAdding(true);}}><AdminIcon name="plus"/> Add admin</button>
          </div>
          <Table compact head={['Name','Role','']}>
            {s.admins.map((a) => (
              <tr key={a.id}>
                <td><Identity name={a.n}/></td>
                <td>{a.r}</td>
                <td>
                  {!CONNECTED&&a.id > 1 && (
                    <button className="btn bad sm" onClick={() => s.removeAdmin(a.id)}>
                      Remove
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </Table>
          <p className="m admin-footnote">{CONNECTED?"Admin accounts are provisioned via the backend CLI. All connected admin accounts have the admin role.":"Roles are labels only in this prototype. The backend must enforce them."}</p>
        </section>
        <section className="card settings-panel">
          <div className="admin-section-heading"><div><h2>Audit log</h2><p className="m">Latest administrative activity</p></div><span className="section-icon"><AdminIcon name="shield"/></span></div>
          {s.log.length ? <ol className="admin-audit-list">{s.log.slice(0,12).map((l,i)=><li key={i}><AdminIcon name="clock"/><div><span>{l.a}</span><time className="m" dateTime={new Date(l.t).toISOString()}>{ago(l.t)}</time></div></li>)}</ol>:<Empty>Every admin action is recorded here.</Empty>}
        </section>
      </div>

      {adding && (
        <Modal
          title="Add admin"
          closeLabel="Close"
          onClose={() => {setNameError('');setAdding(false);}}
          width={520}
          actions={
            <button
              className="btn"
              onClick={() => {
                if (!name.trim()) {setNameError('Enter a name');return;}
                s.addAdmin(name.trim(), role);
                setAdding(false);
                setName('');
                setNameError('');
                toast('Admin added');
              }}
            >
              Add
            </button>
          }
        >
          <div className="form">
            <div className="f h6">
              <label className="lab" htmlFor="a_n">
                Name
              </label>
              <input id="a_n" value={name} aria-invalid={!!nameError} aria-describedby={nameError?'admin-name-error':undefined} onChange={(e)=>{setName(e.target.value);setNameError('');}} />
              {nameError&&<p className="admin-field-error" id="admin-name-error" role="alert">{nameError}</p>}
            </div>
            <div className="f h6">
              <label className="lab" htmlFor="a_r">
                Role
              </label>
              <select id="a_r" value={role} onChange={(e) => setRole(e.target.value)}>
                <option>Operations</option>
                <option>Support</option>
                <option>Finance</option>
              </select>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
