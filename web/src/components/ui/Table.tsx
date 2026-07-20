import React from 'react';

export interface Column<T> {
  /** Unique key for this column. */
  key: string;
  /** Header label. */
  header: React.ReactNode;
  /** Cell renderer for a row. */
  render: (row: T) => React.ReactNode;
  /** Optional fixed width (e.g. "160px"). */
  width?: string;
  /** Text alignment. */
  align?: 'left' | 'right' | 'center';
}

export interface TableProps<T> {
  columns: Column<T>[];
  rows: T[];
  /** Stable key extractor for each row. */
  rowKey: (row: T) => string;
  /** Optional row click handler (adds clickable styling). */
  onRowClick?: (row: T) => void;
  /** Rendered in place of the body when there are no rows. */
  empty?: React.ReactNode;
}

/**
 * Small declarative table. Provide a `columns` array and `rows`; the
 * component owns the thead/tbody markup and horizontal-scroll wrapper.
 */
export function Table<T>({ columns, rows, rowKey, onRowClick, empty }: TableProps<T>) {
  return (
    <div className="table-wrap">
      <table className={['table', onRowClick ? 'table--clickable' : ''].filter(Boolean).join(' ')}>
        <thead>
          <tr>
            {columns.map((col) => (
              <th
                key={col.key}
                style={{ width: col.width, textAlign: col.align ?? 'left' }}
              >
                {col.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td colSpan={columns.length} style={{ padding: 0 }}>
                {empty ?? null}
              </td>
            </tr>
          ) : (
            rows.map((row) => (
              <tr key={rowKey(row)} onClick={onRowClick ? () => onRowClick(row) : undefined}>
                {columns.map((col) => (
                  <td key={col.key} style={{ textAlign: col.align ?? 'left' }}>
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default Table;
