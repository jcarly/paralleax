import type { ReactNode } from 'react';
import type { PrototypeItem } from './ParalleaxPrototypeData.js';

export function ItemTree({ items, depth = 0 }: { items: PrototypeItem[]; depth?: number }) {
  return (
    <div className="pp-tree">
      {items.map((item) => (
        <div key={item.name}>
          <button className="pp-tree-row" style={{ paddingLeft: 10 + depth * 18 }}>
            <span>{item.children ? '⌄' : '·'}</span>
            <span className="pp-item-icon">▣</span>
            <span>{item.name}</span>
            <small>×{item.qty}</small>
            <span className="pp-grip">⠿</span>
          </button>
          {item.children && <ItemTree items={item.children} depth={depth + 1} />}
        </div>
      ))}
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="pp-field">
      <span>{label}</span>
      {children}
    </label>
  );
}
