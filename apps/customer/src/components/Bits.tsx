import { useEffect, useState, type CSSProperties } from 'react';
import type { Diet } from '../types';
import type { CatalogueImageSource } from '@swad/shared';
import { Icon } from './Icon';
import { connected } from '../services/connected';

/** Image with a styled placeholder if the photo is missing or fails to load. */
export function Img({ src, alt, style, className, priority=false }: { src?: string; alt: string; style?: CSSProperties; className?: string; priority?:boolean }) {
  const [failedSrc, setFailedSrc] = useState<string>();
  const url=connected.mediaSource(src);
  if (!url || failedSrc === url)
    return (
      <div className={`ph ${className ?? ''}`} style={style} role={alt ? 'img' : undefined} aria-label={alt || undefined} aria-hidden={!alt || undefined}>
        {alt || <Icon name="image" style={{ width: '1.75rem', height: '1.75rem', opacity: 0.65 }} />}
      </div>
    );
  return <img src={url} alt={alt} loading={priority?"eager":"lazy"} decoding="async" fetchPriority={priority?"high":undefined} style={style} className={className} onError={() => setFailedSrc(url)} />;
}

/** Explicitly distinguish a menu illustration from a merchant's own photo. */
export function PhotoLabel({source,overlay=false}:{source?:CatalogueImageSource|null;overlay?:boolean}) {
  if(source!=='illustrative'&&source!=='placeholder')return null;
  return <span className={'catalogue-photo-label'+(overlay?' on-photo':'')}>{source==='illustrative'?'Illustrative photo':'Photo unavailable'}</span>;
}

const DIET_LABEL: Record<Diet, string> = { veg: 'Vegetarian', egg: 'Contains egg', nonveg: 'Non-vegetarian' };
export const VegMark = ({ diet }: { diet: Diet }) => <span className={`vm ${diet}`} title={DIET_LABEL[diet]} aria-label={DIET_LABEL[diet]} role="img" />;

export function Stars({ value, onChange, label }: { value: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="stars" role="radiogroup" aria-label={label} onKeyDown={e => {
      if (!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key)) return;
      e.preventDefault();
      const next = e.key === 'Home' ? 1 : e.key === 'End' ? 5 : ((value || 1) + (['ArrowRight','ArrowDown'].includes(e.key) ? 0 : 3)) % 5 + 1;
      onChange(next);
      e.currentTarget.querySelectorAll<HTMLButtonElement>('button')[next - 1]?.focus();
    }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" role="radio" tabIndex={(value || 1) === n ? 0 : -1} aria-checked={value === n} aria-label={`${n} star${n > 1 ? 's' : ''}`} className={n <= value ? 'on' : ''} onClick={() => onChange(n)}>
          ★
        </button>
      ))}
    </div>
  );
}

/** Re-render every `ms` milliseconds (used by live order tracking). Returns the current time. */
export function useTick(ms: number) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), ms);
    return () => window.clearInterval(t);
  }, [ms]);
  return now;
}
