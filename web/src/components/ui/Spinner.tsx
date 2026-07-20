import React from 'react';

export interface SpinnerProps {
  size?: number;
  /** Border thickness in px. */
  thickness?: number;
  /** Center within a padded block. */
  center?: boolean;
  label?: string;
}

export const Spinner: React.FC<SpinnerProps> = ({
  size = 20,
  thickness = 2,
  center = false,
  label = 'Се вчитува',
}) => {
  const el = (
    <span
      className="spinner"
      role="status"
      aria-label={label}
      style={{ width: size, height: size, borderWidth: thickness }}
    />
  );
  return center ? <div className="spinner-center">{el}</div> : el;
};

export default Spinner;
