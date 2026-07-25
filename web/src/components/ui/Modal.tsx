import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { IconButton } from './IconButton';

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  /** Footer content, typically action buttons. */
  footer?: React.ReactNode;
  children?: React.ReactNode;
}

/**
 * Lightweight centered modal. Closes on Escape and on overlay click.
 * Renders nothing when `open` is false. Portals to <body> so the fixed
 * overlay escapes any `position: sticky`/`transform` ancestor stacking
 * context (otherwise sticky page chrome can paint over the modal).
 */
export const Modal: React.FC<ModalProps> = ({ open, onClose, title, footer, children }) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return createPortal(
    <div className="modal-overlay" onMouseDown={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className="modal__header">
          {title ? <h2 className="modal__title">{title}</h2> : <span />}
          <IconButton aria-label="Затвори" onClick={onClose}>
            <X size={18} />
          </IconButton>
        </header>
        <div className="modal__body">{children}</div>
        {footer && <footer className="modal__footer">{footer}</footer>}
      </div>
    </div>,
    document.body,
  );
};

export default Modal;
