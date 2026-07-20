import React from 'react';

export interface CardProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Optional header title. */
  title?: React.ReactNode;
  /** Optional right-aligned header content (actions). */
  actions?: React.ReactNode;
  /** Remove body padding (e.g. when embedding a Table). */
  flush?: boolean;
}

export const Card: React.FC<CardProps> = ({
  title,
  actions,
  flush = false,
  className = '',
  children,
  ...rest
}) => {
  return (
    <section className={['card', className].filter(Boolean).join(' ')} {...rest}>
      {(title || actions) && (
        <header className="card__header">
          {title ? <h2 className="card__title">{title}</h2> : <span />}
          {actions}
        </header>
      )}
      <div className={flush ? 'card__body card__body--flush' : 'card__body'}>{children}</div>
    </section>
  );
};

export default Card;
