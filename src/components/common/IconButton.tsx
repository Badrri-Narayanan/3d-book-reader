import type { ButtonHTMLAttributes, ReactNode } from 'react';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
  active?: boolean;
}

/** 44×44 touch target with an accessible name and tooltip. */
export function IconButton({ label, children, active, className = '', ...rest }: Props) {
  return (
    <button type="button" aria-label={label} title={label} aria-pressed={active} className={`icon-btn ${active ? 'text-brass-300' : ''} ${className}`} {...rest}>
      {children}
    </button>
  );
}
