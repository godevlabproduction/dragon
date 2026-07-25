import React from 'react';

export interface ChipProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  /** Filled/selected state. */
  selected?: boolean;
}

/**
 * Toggleable pill button (filters, multi-select tags, segmented choices).
 */
export const Chip: React.FC<ChipProps> = ({
  selected = false,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const cls = ['chip', selected ? 'chip--selected' : '', className].filter(Boolean).join(' ');
  return (
    <button type={type} className={cls} aria-pressed={selected} {...rest}>
      {children}
    </button>
  );
};

export default Chip;
