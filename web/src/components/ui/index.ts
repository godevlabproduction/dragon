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

export { Select } from './Select';
export type { SelectProps } from './Select';

export { SearchInput } from './SearchInput';
export type { SearchInputProps } from './SearchInput';

export { Textarea } from './Textarea';
export type { TextareaProps } from './Textarea';

export { IconButton } from './IconButton';
export type { IconButtonProps } from './IconButton';

export { Skeleton } from './Skeleton';
export type { SkeletonProps } from './Skeleton';

export { Chip } from './Chip';
export type { ChipProps } from './Chip';

export { Tabs } from './Tabs';
export type { TabItem, TabsProps } from './Tabs';

export { ConfirmDialog } from './ConfirmDialog';
export type { ConfirmDialogProps } from './ConfirmDialog';

export { ToastProvider, useToast } from './Toast';
export type { ToastApi } from './Toast';
