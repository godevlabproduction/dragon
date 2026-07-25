import React from 'react';

export interface TabItem {
  key: string;
  label: React.ReactNode;
}

export interface TabsProps {
  items: TabItem[];
  active: string;
  onChange: (key: string) => void;
}

/**
 * Pill-style tab switcher (the FeedPage look): a soft rounded track with
 * the active tab lifted onto a white pill.
 */
export const Tabs: React.FC<TabsProps> = ({ items, active, onChange }) => {
  return (
    <div className="tabs" role="tablist">
      {items.map((t) => (
        <button
          key={t.key}
          type="button"
          role="tab"
          aria-selected={t.key === active}
          className={`tabs__btn ${t.key === active ? 'is-active' : ''}`}
          onClick={() => onChange(t.key)}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
};

export default Tabs;
