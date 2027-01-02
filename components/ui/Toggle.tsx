'use client';

/**
 * Toggle — UI revamp foundations (study §10).
 *
 * iOS-measure switch (51×31 track, 27 knob). On = ink: "on" is persistent
 * product state, not an action, so it never gets the action accent at any
 * saturation (Deslop Tell 3; residuals pass — the desaturated blue still
 * read as spent blue across a settings page, so the on-state moved to the
 * ink grammar the rest of the state system uses). Off = warm neutral. 200ms
 * ease-out travel, no bounce. Label and optional
 * description sit left, the switch right — settings rows everywhere use
 * this one component. role="switch" carries the state to assistive tech.
 */

export interface ToggleProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
  className?: string;
}

export function Toggle({ checked, onChange, label, description, disabled, className = '' }: ToggleProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`flex w-full items-center justify-between gap-4 py-1 text-left disabled:cursor-not-allowed disabled:opacity-45 ${className}`}
    >
      <span className="min-w-0">
        <span className="block text-ui font-medium text-ink">{label}</span>
        {description ? <span className="block text-caption text-text-muted">{description}</span> : null}
      </span>
      <span
        aria-hidden="true"
        className={`relative h-[31px] w-[51px] flex-none rounded-full transition-colors duration-200 ease-out ${
          checked ? 'bg-ink' : 'bg-neutral-300'
        }`}
      >
        <span
          className={`absolute left-[2px] top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-card transition-transform duration-200 ease-out ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </span>
    </button>
  );
}
