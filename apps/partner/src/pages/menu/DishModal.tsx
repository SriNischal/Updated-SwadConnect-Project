import { useEffect, useState } from 'react';
import { CONNECTED } from '../../services/connected';
import { previewDishPhotos, type DishPhotoMatch } from '../../services/dishPhotos';
import { PhotoField } from '../../components/PhotoField';
import { Modal } from '@swad/ui';
import type { Dish } from '../../types';

interface Props {
  dish: Dish;
  sections: string[];
  onClose: () => void;
  onSave: (d: Dish) => void | Promise<void>;
}

export function DishModal({ dish, sections, onClose, onSave }: Props) {
  const [error, setError] = useState('');
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [d, setD] = useState<Dish>(dish);
  const up = (patch: Partial<Dish>) => setD((x) => ({ ...x, ...patch }));
  const [match,setMatch]=useState<DishPhotoMatch>();
  const [matching,setMatching]=useState(false);
  useEffect(()=>{
    setMatch(undefined);setMatching(false);
    if(!CONNECTED||d.img||!d.n.trim())return;
    let current=true;
    setMatching(true);
    const timer=window.setTimeout(()=>{
      previewDishPhotos([{n:d.n,sec:d.sec,veg:d.veg}])
        .then(result=>{if(current)setMatch(result.items[0]);})
        .catch(()=>{/* The backend still resolves the photo on save. */})
        .finally(()=>{if(current)setMatching(false);});
    },250);
    return ()=>{current=false;window.clearTimeout(timer);};
  },[d.n,d.sec,d.veg,d.img]);

  return (
    <Modal
      title={dish.id ? 'Edit dish' : 'Add dish'}
      onClose={() => { if (!saving) onClose(); }}
      width={720}
      actions={
        <button
          className="btn" disabled={loadingPhoto || saving}
          onClick={async () => {
            if (!d.n.trim()) { setError('Enter a dish name'); document.getElementById('m_n')?.focus(); return; }
            setSaving(true); setSaveError('');
            try { await onSave({ ...d, n: d.n.trim(), desc: d.desc?.trim(), variants: d.variants?.trim(), addons: d.addons?.trim(), prep: d.prep || 15 }); }
            catch (err) { setSaveError(err instanceof Error ? err.message : 'Could not save dish. Try again.'); }
            finally { setSaving(false); }
          }}
        >
          {saving ? "Saving…" : "Save dish"}
        </button>
      }
    >
      {saveError && <p className="partner-field-error" role="alert">{saveError}</p>}
      <div className="form partner-dish-form">
        <h3 className="partner-form-group">Dish details</h3>
        <div className="f">
          <label className="lab" htmlFor="m_n">
            Dish name
          </label>
          <input id="m_n" value={d.n} aria-invalid={!!error} aria-describedby={error?"dish-name-error":undefined} onChange={(e) => { up({ n: e.target.value });setError(''); }} />
          {error&&<p className="partner-field-error" role="alert" id="dish-name-error">{error}</p>}
        </div>
        <div className="f">
          <label className="lab" htmlFor="m_d">
            Description
          </label>
          <input id="m_d" placeholder="Short line customers see" value={d.desc ?? ''} onChange={(e) => up({ desc: e.target.value })} />
        </div>
        <div className="f h6">
          <label className="lab" htmlFor="m_p">
            Price (₹)
          </label>
          <input id="m_p" type="number" min={0} value={d.price} onChange={(e) => up({ price: +e.target.value || 0 })} />
        </div>
        <div className="f h6">
          <label className="lab" htmlFor="m_t">
            Prep time (min)
          </label>
          <input id="m_t" type="number" min={1} value={d.prep} onChange={(e) => up({ prep: +e.target.value || 0 })} />
        </div>
        <PhotoField label="Dish photo" value={d.img} onChange={img=>up({img})} onBusyChange={setLoadingPhoto} disabled={saving} shape="square"
          fallbackSrc={match?.img}
          fallbackLabel={matching?'Finding a matching photo…':match?.imageSource==='illustrative'?'Automatically matched · Illustrative photo':match?.imageSource==='placeholder'?'No reliable match · Photo unavailable':undefined}
          defaultHint="Optional. If you leave this blank, a matching illustrative photo is selected automatically. Upload your own to replace it."/>
        <div className="f h6"><label className="lab">Protein (g per serving, optional)<input type="number" min={0} max={200} step="any" value={d.protein??''} onChange={e=>up({protein:e.target.value===''?undefined:+e.target.value})}/></label></div>
        <div className="f h6"><label className="lab">Calories (kcal, optional)<input type="number" min={0} max={5000} step="any" value={d.kcal??''} onChange={e=>up({kcal:e.target.value===''?undefined:+e.target.value})}/></label></div>
        <h3 className="partner-form-group">Serving hours and choices</h3>
        <div className="f h6">
          <label className="lab" htmlFor="m_f">
            Available from
          </label>
          <input id="m_f" type="time" value={d.from ?? ''} onChange={(e) => up({ from: e.target.value })} />
        </div>
        <div className="f h6">
          <label className="lab" htmlFor="m_to">
            Available until
          </label>
          <input id="m_to" type="time" value={d.to ?? ''} onChange={(e) => up({ to: e.target.value })} />
        </div>
        <div className="f">
          <label className="lab" htmlFor="m_vr">
            Sizes or variants (one per line: name, price)
          </label>
          <textarea id="m_vr" rows={2} placeholder="Half, 150" value={d.variants ?? ''} onChange={(e) => up({ variants: e.target.value })} />
        </div>
        <div className="f">
          <label className="lab" htmlFor="m_ad">
            Add-ons (one per line: name, price)
          </label>
          <textarea id="m_ad" rows={2} placeholder="Extra raita, 20" value={d.addons ?? ''} onChange={(e) => up({ addons: e.target.value })} />
        </div>
        <h3 className="partner-form-group">Menu organisation</h3>
        <div className="f">
          <label className="lab" htmlFor="m_s">
            Section
          </label>
          <select id="m_s" value={d.sec} onChange={(e) => up({ sec: e.target.value })}>
            <option value="">Not in a section</option>
            {sections.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </div>
        <div className="f h6">
          <label className="choice-tile">
            <input type="checkbox" style={{ width: 'auto' }} checked={d.veg} onChange={(e) => up({ veg: e.target.checked })} /> Vegetarian
          </label>
        </div>
        <div className="f h6">
          <label className="choice-tile">
            <input type="checkbox" style={{ width: 'auto' }} checked={d.best} onChange={(e) => up({ best: e.target.checked })} /> Bestseller
          </label>
        </div>
      </div>
    </Modal>
  );
}
