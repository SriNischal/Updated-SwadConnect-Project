import type { CSSProperties } from 'react';

interface Option<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function ChipTabs<T extends string>({
  value,
  options,
  onChange,
  style,
}: {
  value: T;
  options: Option<T>[];
  onChange: (v: T) => void;
  style?: CSSProperties;
}) {
  return (
    <div className="seg chip-tabs" style={{ marginBottom: '0.625rem', ...style }}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          className={`chip${value === o.value ? ' on' : ''}`}
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
        >
          {o.label}
          {o.count !== undefined ? ` ${o.count}` : ''}
        </button>
      ))}
    </div>
  );
}
