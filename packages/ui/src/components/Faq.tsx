import type { FaqGroup } from '@swad/shared';

export function Faq({ groups }: { groups: FaqGroup[] }) {
  return (
    <div className="card">
      {groups.map(([title, items]) => (
        <section key={title}>
          <div className="lab" style={{ margin: '0.875rem 0 0.125rem' }}>
            {title}
          </div>
          {items.map(([q, a]) => (
            <details key={q}>
              <summary>{q}</summary>
              <p className="m">{a}</p>
            </details>
          ))}
        </section>
      ))}
    </div>
  );
}
