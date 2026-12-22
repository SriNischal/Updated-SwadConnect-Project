import { createContext, useContext, useId, useLayoutEffect, useState, type ReactNode } from 'react';
import { Modal } from './Modal';

const options = [
  { value: 'auto', label: 'Automatic', detail: 'Use your browser’s text-size setting', scale: 1 },
  { value: 'comfortable', label: 'Comfortable', detail: '15% larger text and controls', scale: 1.15 },
  { value: 'large', label: 'Large', detail: '30% larger text and controls', scale: 1.3 },
  { value: 'extra', label: 'Extra large', detail: '50% larger text and controls', scale: 1.5 },
] as const;
type Size = typeof options[number]['value'];
const KEY = 'swadconnect-display-size';
const Context = createContext<{ size: Size; setSize: (value: Size) => void }>({ size: 'auto', setSize: () => {} });
function initialSize(): Size {
  try {
    const stored = localStorage.getItem(KEY);
    return options.find((item) => item.value === stored)?.value ?? 'auto';
  } catch { return 'auto'; }
}

export function DisplaySettingsProvider({ children }: { children: ReactNode }) {
  const [size, setSize] = useState<Size>(initialSize);
  useLayoutEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--display-scale', String(options.find((item) => item.value === size)?.scale ?? 1));
    root.dataset.displaySize = size;
    try { localStorage.setItem(KEY, size); } catch { /* local preference is optional */ }
  }, [size]);

  useLayoutEffect(() => {
    // Modern mobile browsers expose the visual viewport when the keyboard opens.
    const root = document.documentElement;
    const viewport = window.visualViewport;
    const update = () => {
      const el = document.activeElement;
      const editing = el instanceof HTMLElement && el.matches('textarea, input:not([type=radio]):not([type=checkbox]):not([type=button]):not([type=submit])');
      const keyboard = !!(editing && viewport && viewport.scale <= 1.1 && window.innerHeight - viewport.height > 120);
      root.dataset.keyboard = String(keyboard);
    };
    viewport?.addEventListener('resize', update);
    window.addEventListener('resize', update);
    document.addEventListener('focusin', update);
    document.addEventListener('focusout', update);
    return () => {
      viewport?.removeEventListener('resize', update);
      window.removeEventListener('resize', update);
      document.removeEventListener('focusin', update);
      document.removeEventListener('focusout', update);
    };
  }, []);

  return <Context.Provider value={{ size, setSize }}>{children}</Context.Provider>;
}

export function DisplaySettings({ onClose }: { onClose: () => void }) {
  const { size, setSize } = useContext(Context);
  const id = useId();
  return (
    <Modal title="Display size" onClose={onClose} closeLabel="Done">
      <p className="sub">Choose a comfortable size. The layout and tap targets adjust automatically as space changes.</p>
      <fieldset className="display-options">
        <legend className="sr-only">Text and control size</legend>
        {options.map((item) => (
          <label key={item.value} className={`choice-tile${size === item.value ? ' selected' : ''}`}>
            <input type="radio" name={id} checked={size === item.value} onChange={() => setSize(item.value)} />
            <span className="choice-text"><strong>{item.label}</strong><span className="m">{item.detail}</span></span>
          </label>
        ))}
      </fieldset>
    </Modal>
  );
}
