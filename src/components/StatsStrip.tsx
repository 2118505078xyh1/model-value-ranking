import type { ReactNode } from 'react';

export interface StatItem {
  value: ReactNode;
  label: string;
  note: string;
}

export function StatsStrip({ items }: { items: StatItem[] }) {
  return (
    <div className="container">
      <div className="stats-strip">
        {items.map((item, index) => (
          <div className="stat-cell" key={item.label}>
            <span className="stat-index" aria-hidden="true">
              0{index + 1}
            </span>
            <div className="stat-value">{item.value}</div>
            <div className="stat-label">{item.label}</div>
            <div className="stat-note">{item.note}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
