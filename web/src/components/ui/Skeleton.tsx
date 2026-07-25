import React from 'react';

export interface SkeletonProps {
  /** line = thin text row, block = rounded rectangle, circle = avatar. */
  variant?: 'line' | 'block' | 'circle';
  width?: number | string;
  height?: number | string;
  className?: string;
  style?: React.CSSProperties;
}

/**
 * Loading placeholder with a subtle pulse (disabled under
 * prefers-reduced-motion). Size it via `width`/`height`.
 */
export const Skeleton: React.FC<SkeletonProps> = ({
  variant = 'line',
  width,
  height,
  className = '',
  style,
}) => {
  return (
    <span
      className={['skeleton', `skeleton--${variant}`, className].filter(Boolean).join(' ')}
      style={{ width, height, ...style }}
      aria-hidden
    />
  );
};

export default Skeleton;
