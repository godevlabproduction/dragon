import React from 'react';
import { Skeleton } from './Skeleton';

export interface StatTileProps {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon?: React.ReactNode;
  /** Show a skeleton in place of the value while data loads. */
  loading?: boolean;
}

export const StatTile: React.FC<StatTileProps> = ({ label, value, hint, icon, loading }) => {
  return (
    <div className="stat-tile">
      {icon && <div className="stat-tile__icon">{icon}</div>}
      <div className="stat-tile__body">
        <span className="stat-tile__label">{label}</span>
        <span className="stat-tile__value">
          {loading ? <Skeleton variant="line" width={48} height={22} /> : value}
        </span>
        {hint && <span className="stat-tile__hint">{hint}</span>}
      </div>
    </div>
  );
};

export default StatTile;
