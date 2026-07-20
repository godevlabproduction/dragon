/**
 * UI primitives barrel. Import shared styles once, re-export components.
 *   import { Button, Card, Table } from '../components/ui';
 */
import './ui.css';

export { Button } from './Button';
export type { ButtonProps } from './Button';

export { Input } from './Input';
export type { InputProps } from './Input';

export { Field } from './Field';
export type { FieldProps } from './Field';

export { Card } from './Card';
export type { CardProps } from './Card';

export { Table } from './Table';
export type { Column, TableProps } from './Table';

export { Modal } from './Modal';
export type { ModalProps } from './Modal';

export { StatTile } from './StatTile';
export type { StatTileProps } from './StatTile';

export { Spinner } from './Spinner';
export type { SpinnerProps } from './Spinner';

export { EmptyState } from './EmptyState';
export type { EmptyStateProps } from './EmptyState';

export { Badge, Pill } from './Badge';
export type { BadgeProps, BadgeTone } from './Badge';
