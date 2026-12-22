import type { ReactNode } from 'react';

export type Tone = 'ok' | 'bad' | 'mute' | 'warn';

export function Badge({ tone = 'warn', children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge${tone === 'warn' ? '' : ' ' + tone}`}>{children}</span>;
}
