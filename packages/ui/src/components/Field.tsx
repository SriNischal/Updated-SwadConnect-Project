import type { InputHTMLAttributes } from 'react';

type Props = {
  id: string;
  label: string;
  /** Grid width class: '' (full), 'h6', 'h4', 'h3' */
  span?: '' | 'h6' | 'h4' | 'h3';
  value: string | number;
  onValue: (v: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'id'>;

/** Labelled input for the 12-column .form grid. */
export function Field({ id, label, span = '', value, onValue, ...rest }: Props) {
  return (
    <div className={`f ${span}`}>
      <label className="lab" htmlFor={id}>
        {label}
      </label>
      <input id={id} value={value} onChange={(e) => onValue(e.target.value)} {...rest} />
    </div>
  );
}
