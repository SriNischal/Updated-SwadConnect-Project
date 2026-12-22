import { useState, type ChangeEvent } from 'react';
import { Modal, Switch, useToast } from '@swad/ui';
import { inr } from '@swad/shared';
import { SNOOZE } from '../data/constants';
import { usePartner } from '../store/usePartnerStore';
import type { Dish } from '../types';
import { DishModal } from './menu/DishModal';
import { parseMenuCsv } from './menu/csv';

const NEW_DISH: Dish = { id: 0, n: '', price: 0, prep: 15, sec: '', veg: true, best: false, on: true };

export default function Menu() {
  const s = usePartner();
  const toast = useToast();
  const [section, setSection] = useState('');
  const [editing, setEditing] = useState<Dish | null>(null);
  const [snoozeId, setSnoozeId] = useState<number | null>(null);
  const soldOut = s.dishes.filter((d) => !d.on).length;

  const onImport = (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => {
      const rows = parseMenuCsv(String(r.result));
      s.importDishes(rows);
      toast(rows.length ? `${rows.length} dishes imported` : 'No dishes found. Use columns: name, price, prep, section, veg');
    };
    r.readAsText(f);
    e.target.value = '';
  };

  const groups = ['', ...s.sections];

  return (
    <>
      <div className="head" style={{ alignItems: 'end' }}>
        <div>
          <h1>Menu</h1>
          <p className="sub" style={{ margin: 0 }}>
            {s.dishes.length} dishes · {soldOut} sold out
          </p>
        </div>
        <div className="seg">
          <label className="btn alt" style={{ cursor: 'pointer' }}>
            ⇪ Import from file
            <input type="file" accept=".csv,text/csv" hidden onChange={onImport} />
          </label>
          <button className="btn" onClick={() => setEditing({ ...NEW_DISH })}>
            + Add dish
          </button>
        </div>
      </div>

      <div className="seg" style={{ margin: '1.125rem 0' }}>
        <input placeholder="New section, e.g. Biryani" aria-label="New section" style={{ maxWidth: '18.75rem' }} value={section} onChange={(e) => setSection(e.target.value)} />
        <button
          className="btn alt"
          onClick={() => {
            if (!section.trim()) return toast('Enter a section name');
            s.addSection(section.trim());
            setSection('');
          }}
        >
          Add section
        </button>
      </div>

      {groups.map((sec) => {
        const D = s.dishes.filter((d) => d.sec === sec);
        if (!D.length && !sec) return null;
        return (
          <div className="card" key={sec || '_none'}>
            <div className="sec">
              <span className="lab">Section</span>
              <h2>{sec || 'Not in a section'}</h2>
              <span className="n">{D.length}</span>
              {sec && (
                <button className="link" style={{ marginLeft: 'auto' }} onClick={() => s.removeSection(sec)}>
                  Remove section
                </button>
              )}
            </div>
            {D.length ? (
              D.map((d) => (
                <div className="dish" key={d.id}>
                  {d.img && <img src={d.img} alt="" style={{ width: '3.25rem', height: '3.25rem', borderRadius: '0.625rem', objectFit: 'cover' }} />}
                  <span className={`dot ${d.veg ? 'veg' : 'nv'}`} title={d.veg ? 'Vegetarian' : 'Non-vegetarian'} />
                  <div className="g">
                    <b>{d.n}</b>
                    {d.best && <span className="best">BESTSELLER</span>}
                    <div className="m">
                      {d.desc && (
                        <>
                          {d.desc}
                          <br />
                        </>
                      )}
                      {inr(d.price)} · {d.prep} min
                      {d.until ? ` · Sold out ${d.until}` : ''}
                      {d.from && d.to ? ` · Served ${d.from}–${d.to}` : ''}
                      {d.variants ? ` · ${d.variants.split('\n').length} sizes` : ''}
                      {d.addons ? ` · ${d.addons.split('\n').length} add-ons` : ''}
                    </div>
                  </div>
                  <div className="dish-actions">
                    <Switch checked={d.on} label="In stock" onChange={() => (d.on ? setSnoozeId(d.id) : s.restockDish(d.id))} />
                    <button className="btn alt" aria-label={`Edit ${d.n}`} onClick={() => setEditing({ ...d })}>
                      ✎
                    </button>
                    <button className="btn alt" aria-label={`Delete ${d.n}`} onClick={() => (s.deleteDish(d.id), toast('Dish deleted'))}>
                      🗑
                    </button>
                  </div>
                </div>
              ))
            ) : (
              <div className="m">No dishes yet.</div>
            )}
          </div>
        );
      })}

      {editing && <DishModal dish={editing} sections={s.sections} onClose={() => setEditing(null)} onSave={(d) => (s.saveDish(d), setEditing(null), toast('Dish saved'))} />}

      {snoozeId !== null && (
        <Modal title="Mark sold out" onClose={() => setSnoozeId(null)}>
          <p className="m">When will it be back?</p>
          {SNOOZE.map(([v, l]) => (
            <button
              key={v}
              className="btn alt"
              style={{ display: 'block', width: '100%', marginBottom: '0.5rem', textAlign: 'left' }}
              onClick={() => {
                const d = s.dishes.find((x) => x.id === snoozeId);
                s.snoozeDish(snoozeId, v);
                setSnoozeId(null);
                toast(`${d?.n ?? 'Dish'} marked sold out`);
              }}
            >
              {l}
            </button>
          ))}
        </Modal>
      )}
    </>
  );
}
