import { useId, useState, type ChangeEvent } from 'react';
import { connected } from '../services/connected';

const MAX_FILE = 15 * 1024 * 1024;
const MAX_SIDE = 1200;
const MAX_ENCODED = 1_900_000;

function preparePhoto(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      reject(new Error('Choose a JPEG, PNG or WebP photo.')); return;
    }
    if (file.size > MAX_FILE) {
      reject(new Error('Choose a photo smaller than 15 MB.')); return;
    }
    const image = new Image();
    const url = URL.createObjectURL(file);
    image.onload = () => {
      try {
        const scale = Math.min(1, MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        const context = canvas.getContext('2d');
        if (!context) throw new Error('Could not prepare photo.');
        context.fillStyle = '#ffffff';
        context.fillRect(0, 0, canvas.width, canvas.height);
        context.drawImage(image, 0, 0, canvas.width, canvas.height);
        let data = canvas.toDataURL('image/jpeg', 0.88);
        if (data.length > MAX_ENCODED) data = canvas.toDataURL('image/jpeg', 0.74);
        if (!data.startsWith('data:image/jpeg;base64,') || data.length > MAX_ENCODED) {
          throw new Error('Photo is too large. Choose a smaller image.');
        }
        resolve(data);
      } catch (e) { reject(e); }
      finally { URL.revokeObjectURL(url); }
    };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this photo.')); };
    image.src = url;
  });
}

interface Props {
  label: string;
  value?: string;
  onChange: (value: string) => void;
  onBusyChange: (busy: boolean) => void;
  disabled?: boolean;
  allowUrl?: boolean;
  shape?: 'wide' | 'square';
  fallbackSrc?: string;
  fallbackLabel?: string;
  defaultHint?: string;
}

export function PhotoField({ label, value, onChange, onBusyChange, disabled, allowUrl, shape = 'wide', fallbackSrc, fallbackLabel, defaultHint }: Props) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState<string>();
  const src = connected.mediaSource(value || fallbackSrc);
  const pendingUpload = value?.startsWith('data:');
  const internal = value?.startsWith('/api/v1/catalogue-images/');
  const preview = src && (/^https?:\/\//i.test(src) || src.startsWith('/') || src.startsWith('data:image/')) && failed !== src;

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || disabled || busy) return;
    setBusy(true); onBusyChange(true); setError('');
    try { onChange(await preparePhoto(file)); setFailed(undefined); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not prepare this photo.'); }
    finally { setBusy(false); onBusyChange(false); }
  }

  return <div className="f partner-photo-field">
    <label className="lab" htmlFor={id}>{label}</label>
    <div className={'partner-photo-preview ' + shape}>
      {preview ? <img src={src} alt={label + ' preview'} onError={() => setFailed(src)} /> : <span>{failed === src && src ? 'Photo preview unavailable' : 'No photo selected'}</span>}
    </div>
    {!value&&fallbackLabel&&<p className="m partner-auto-photo-label" role="status">{fallbackLabel}</p>}
    <input type="file" id={id} accept="image/jpeg,image/png,image/webp" onChange={choose} disabled={disabled || busy} aria-describedby={id + '-hint'}/>
    <div className="partner-photo-info"><p className="m" id={id + '-hint'}>{pendingUpload ? 'Ready to save. ' : ''}JPEG, PNG or WebP · up to 15 MB. {defaultHint||'Use only photos intended for customers.'}</p>{value && <button type="button" className="btn alt sm" disabled={disabled || busy} onClick={() => { onChange(''); setError(''); setFailed(undefined); }}>Remove photo</button>}</div>
    {allowUrl && <label className="lab">Or use an image URL<input type="text" inputMode="url" placeholder="https://…" disabled={disabled || busy} value={pendingUpload || internal ? '' : value ?? ''} onChange={e => { onChange(e.target.value); setFailed(undefined); setError(''); }}/></label>}
    {busy && <p className="m" role="status">Preparing photo…</p>}
    {error && <p className="partner-field-error" role="alert">{error}</p>}
  </div>;
}
