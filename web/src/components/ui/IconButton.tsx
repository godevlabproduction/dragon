import React from 'react';

export interface IconButtonProps
  extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, 'aria-label'> {
  /** sm = 26px, md = 32px, lg = 38px. */
  size?: 'sm' | 'md' | 'lg';
  /** 'danger' colors the hover state red (destructive actions). */
  variant?: 'default' | 'danger';
  /** Required · icon-only buttons need an accessible name. */
  'aria-label': string;
  children: React.ReactNode;
}

/**
 * Square icon-only button with hover + focus-visible ring.
 * Use `title` alongside `aria-label` for a pointer tooltip.
 */
export const IconButton: React.FC<IconButtonProps> = ({
  size = 'md',
  variant = 'default',
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const cls = [
    'icon-btn',
    `icon-btn--${size}`,
    variant === 'danger' ? 'icon-btn--danger' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button type={type} className={cls} {...rest}>
      {children}
    </button>
  );
};

export default IconButton;
