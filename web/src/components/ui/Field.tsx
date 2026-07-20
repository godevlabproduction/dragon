import React, { useId } from 'react';
import { Input, type InputProps } from './Input';

export interface FieldProps extends InputProps {
  label: string;
  hint?: string;
  error?: string;
}

/**
 * Label + input + optional hint/error, wired for accessibility.
 * Pass any standard input props straight through.
 */
export const Field: React.FC<FieldProps> = ({ label, hint, error, id, ...inputProps }) => {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const describedBy = error ? `${fieldId}-err` : hint ? `${fieldId}-hint` : undefined;

  return (
    <div className="field">
      <label className="field__label" htmlFor={fieldId}>
        {label}
      </label>
      <Input id={fieldId} invalid={Boolean(error)} aria-describedby={describedBy} {...inputProps} />
      {error ? (
        <span id={`${fieldId}-err`} className="field__error">
          {error}
        </span>
      ) : hint ? (
        <span id={`${fieldId}-hint`} className="field__hint">
          {hint}
        </span>
      ) : null}
    </div>
  );
};

export default Field;
