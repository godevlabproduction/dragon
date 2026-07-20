import React from 'react';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'danger';

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
}

/** Small status pill. Also exported as `Pill` for readability at call sites. */
export const Badge: React.FC<BadgeProps> = ({ tone = 'neutral', className = '', children, ...rest }) => {
  return (
    <span className={['badge', `badge--${tone}`, className].filter(Boolean).join(' ')} {...rest}>
      {children}
    </span>
  );
};

export const Pill = Badge;
export default Badge;
