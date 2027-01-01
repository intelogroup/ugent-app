'use client';

import type { ReactNode } from 'react';

/**
 * SegmentedControl — UI revamp, added by the Quiz PR (study §8/§9).
 *
 * The one control grammar the foundations set did not cover: a mode or
 * preset switch where the options sit side by side and exactly one is
 * active (Create Test's Timed/Tutor mode, its question-count presets).
 * Tabs (underline) switch views; Chips display values; this switches a
 * value. Selected = a raised surface chip with ink text (Deslop Tell 3:
 * selection is material + ink, never a saturated blue fill — the accent is
 * rationed to the one primary action); options may carry a one-line
 * description (muse-taste segmented-chip rule: the consequence in plain
 * language, under the label).
 */

export interface SegmentedOption<T extends string = string> {
  value: T;
  label: ReactNode;
  description?: string;
}

export interface SegmentedControlProps<T extends string = string> {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  size?: 'md' | 'sm';
  className?: string;
}

export function SegmentedControl<T extends string = string>({
  options,
  value,
  onChange,
  ariaLabel,
  size = 'md',
  className = '',
}: SegmentedControlProps<T>) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className={`flex gap-1 rounded-full bg-sunken p-1 ${className}`}
    >
      {options.map((option) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(option.value)}
            className={`pressable flex flex-1 flex-col items-center justify-center rounded-full text-center transition-colors duration-150 ${
              size === 'sm' ? 'min-h-9 px-3 py-1' : 'min-h-11 px-4 py-1.5'
            } ${
              active
                ? 'bg-background-primary font-semibold text-ink shadow-card'
                : 'font-medium text-text-muted hover:text-ink'
            }`}
          >
            <span className={size === 'sm' ? 'text-ui leading-tight' : 'text-body leading-tight'}>
              {option.label}
            </span>
            {option.description && (
              <span
                className={`text-caption leading-tight ${active ? 'text-text-muted' : 'text-text-subtle'}`}
              >
                {option.description}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
