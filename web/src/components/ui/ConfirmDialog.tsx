import React from 'react';
import { Modal } from './Modal';
import { Button } from './Button';

export interface ConfirmDialogProps {
  open: boolean;
  title?: React.ReactNode;
  message?: React.ReactNode;
  confirmLabel?: string;
  /** Destructive styling for the confirm button (default). */
  danger?: boolean;
  onConfirm: () => void;
  onClose: () => void;
}

/**
 * Small confirmation modal replacing window.confirm(). The caller closes it
 * (set open=false) from both onConfirm and onClose.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  open,
  title = 'Потврди',
  message,
  confirmLabel = 'Избриши',
  danger = true,
  onConfirm,
  onClose,
}) => {
  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Откажи
          </Button>
          <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <p>{message}</p>}
    </Modal>
  );
};

export default ConfirmDialog;
