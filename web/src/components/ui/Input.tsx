import React from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ invalid = false, className = '', ...rest }, ref) => {
    const cls = ['input', invalid ? 'input--error' : '', className].filter(Boolean).join(' ');
    return <input ref={ref} className={cls} {...rest} />;
  }
);
Input.displayName = 'Input';

export default Input;
