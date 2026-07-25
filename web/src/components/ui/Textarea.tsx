import React from 'react';

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

/**
 * Multiline input sharing the `.input` look (border, colors, focus ring).
 * Vertically resizable; pass `rows` to size it (defaults to 3).
 */
export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ invalid = false, rows = 3, className = '', ...rest }, ref) => {
    const cls = ['input', 'textarea', invalid ? 'input--error' : '', className]
      .filter(Boolean)
      .join(' ');
    return <textarea ref={ref} rows={rows} className={cls} {...rest} />;
  }
);
Textarea.displayName = 'Textarea';

export default Textarea;
