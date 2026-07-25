import React from 'react';

export interface SelectProps
  extends Omit<React.SelectHTMLAttributes<HTMLSelectElement>, 'size'> {
  /** 'sm' shrinks padding/font for toolbars and sidebars. */
  size?: 'sm' | 'md';
}

/**
 * Styled native select. Reuses the `.input` class so it inherits the
 * shared border, colors and focus ring. Pass <option> elements as children.
 */
export const Select = React.forwardRef<HTMLSelectElement, SelectProps>(
  ({ size = 'md', className = '', children, ...rest }, ref) => {
    const cls = ['input', 'select', size === 'sm' ? 'select--sm' : '', className]
      .filter(Boolean)
      .join(' ');
    return (
      <select ref={ref} className={cls} {...rest}>
        {children}
      </select>
    );
  }
);
Select.displayName = 'Select';

export default Select;
