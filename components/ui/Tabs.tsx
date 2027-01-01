'use client';

import type { ComponentType } from 'react';

/**
 * Tabs — UI revamp foundations (study §10).
 *
 * The tab grammar: INK text + a 2px accent underline for the active tab
 * (Deslop Tell 3 — selection is ink + a mark of accent, not accent text),
 * muted text for the rest, never a filled pill (pills read as
 * buttons next to real buttons). Keyboard/screen-reader semantics are the
 * native tablist roles.
 */

export interface TabItem {
  id: string;
  label: string;
  icon?: ComponentType<{ className?: string }>;
}

export interface TabsProps {
  tabs: TabItem[];
  value: string;
  onChange: (id: string) => void;
  ariaLabel: string;
  className?: string;
}

export function Tabs({ tabs, value, onChange, ariaLabel, className = '' }: TabsProps) {
  return (
    <div role="tablist" aria-label={ariaLabel} className={`flex gap-1 border-b border-neutral-200 ${className}`}>
      {tabs.map((tab) => {
        const active = tab.id === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`relative -mb-px inline-flex items-center gap-1.5 px-3 pb-2.5 pt-2 text-ui transition-colors duration-150 ${
              active ? 'font-semibold text-ink' : 'font-medium text-text-muted hover:text-ink'
            }`}
          >
            {Icon ? <Icon className="h-4 w-4" /> : null}
            {tab.label}
            {active && (
              <span aria-hidden="true" className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-action" />
            )}
          </button>
        );
      })}
    </div>
  );
}
