import { Children, cloneElement, isValidElement, type ReactNode } from 'react';

type CellProps = { children?: ReactNode; role?: string };
type RowProps = { children?: ReactNode; role?: string };

/** Keep a desktop table and show the same cells as labelled cards on phones. */
export function ResponsiveTable({ head, children }: { head: string[]; children: ReactNode }) {
  return (
    <div className="tw responsive-table">
      <table role="table">
        <thead role="rowgroup">
          <tr role="row">
            {head.map((h, i) => <th key={i} role="columnheader" scope="col">{h || <span className="sr-only">Actions</span>}</th>)}
          </tr>
        </thead>
        <tbody role="rowgroup">
          {Children.map(children, (row) => {
            if (!isValidElement<RowProps>(row) || row.type !== 'tr') return row;
            return cloneElement(row, { role: 'row' }, Children.map(row.props.children, (cell, i) => {
              if (!isValidElement<CellProps>(cell) || cell.type !== 'td') return cell;
              return cloneElement(cell, { role: 'cell' },
                <span className="mobile-cell-label" aria-hidden="true">{head[i] || 'Actions'}</span>,
                <div className="cell-value">{cell.props.children}</div>
              );
            }));
          })}
        </tbody>
      </table>
    </div>
  );
}
