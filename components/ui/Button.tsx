'use client';

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

/**
 * Button — UI revamp foundations (study §1, Rulings 2 + 3).
 *
 * One primary action per view, in the action blue; the variant grammar is
 * primary / secondary / danger / ghost and nothing else. All states are
 * specified: hover, active (scale 0.97), disabled (sunken, muted, no press),
 * loading (label width locked, spinner centered over it, aria-busy).
 * Visuals come from the .btn-* classes in app/globals.css so the React
 * component and the legacy class usages can never drift apart.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'danger' | 'ghost';
export type ButtonSize = 'md' | 'sm';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary: 'btn-primary',
  secondary: 'btn-secondary',
  danger: 'btn-danger',
  ghost: 'btn-ghost',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, className = '', children, type = 'button', ...rest },
  ref,
) {
  const sizeClass = size === 'sm' ? '!min-h-9 px-4 text-[13px]' : '';
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={`relative inline-flex items-center justify-center gap-2 ${VARIANT_CLASS[variant]} ${sizeClass} ${className}`}
      {...rest}
    >
      {loading && (
        <svg
          className="absolute h-4 w-4 animate-spin motion-reduce:animate-none"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" opacity="0.25" />
          <path d="M22 12a10 10 0 0 0-10-10v3a7 7 0 0 1 7 7h3Z" fill="currentColor" />
        </svg>
      )}
      <span className={loading ? 'invisible' : undefined}>{children}</span>
    </button>
  );
});
