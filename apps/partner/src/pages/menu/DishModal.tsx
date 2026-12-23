import { useState, type ChangeEvent } from 'react';
import { Modal } from '@swad/ui';
import type { Dish } from '../../types';

interface Props {
  dish: Dish;
  sections: string[];
  onClose: () => void;
  onSave: (d: Dish) => void;
}

/** Resize a photo to 160px and keep it as a data URL. Replace with an upload to the API later. */
function resizeImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      const c = document.createElement('canvas');
      const k = Math.min(1, 160 / Math.max(img.width, img.height));
      c.width = img.width * k;
      c.height = img.height * k;
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read image')); };
    img.src = url;
  });
}

export function DishModal({ dish, sections, onClose, onSave }: Props) {
  const [error, setError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const [loadingPhoto, setLoadingPhoto] = useState(false);
  const [d, setD] = useState<Dish>(dish);
  const up = (patch: Partial<Dish>) => setD((x) => ({ ...x, ...patch }));

  const onPhoto = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    setLoadingPhoto(true);setPhotoError('');
    try { up({img: await resizeImage(f)}); }
    catch { setPhotoError('Could not read this image. Choose another photo.'); }
    finally { setLoadingPhoto(false); e.target.value=''; }
  };

  return (
    <Modal
      title={dish.id ? 'Edit dish' : 'Add dish'}
      onClose={onClose}
      width={720}
      actions={
        <button
          className="btn" disabled={loadingPhoto}
          onClick={() => {
            if (!d.n.trim()) { setError('Enter a dish name'); document.getElementById('m_n')?.focus(); return; }
            onSave({ ...d, n: d.n.trim(), desc: d.desc?.trim(), variants: d.variants?.trim(), addons: d.addons?.trim(), prep: d.prep || 15 });
          }}
        >
          Save dish
        </button>
      }
    >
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
        <div className="f">
          <label className="lab" htmlFor="m_img">
            Photo
          </label>
          <input id="m_img" type="file" accept="image/*" onChange={onPhoto} disabled={loadingPhoto}/>
          {loadingPhoto&&<p role="status" className="m">Preparing photo…</p>}{photoError&&<p className="partner-field-error" role="alert">{photoError}</p>}
          {d.img && <img src={d.img} alt="Dish preview" style={{ width: '4rem', height: '4rem', objectFit: 'cover', borderRadius: '0.625rem', marginTop: '0.5rem' }} />}
        </div>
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
