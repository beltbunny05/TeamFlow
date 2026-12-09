import { Button } from './Button'

export function Table({ caption, columns, rows, rowKey = (row) => row.id, onRowClick }) {
  return <div className="ui-table-wrap"><table className="ui-table"><caption className="sr-only">{caption}</caption><thead><tr>{columns.map((column) => <th key={column.key} scope="col">{column.label}</th>)}</tr></thead><tbody>{rows.map((row) => <tr key={rowKey(row)} tabIndex={onRowClick ? 0 : undefined} onClick={onRowClick ? () => onRowClick(row) : undefined} onKeyDown={onRowClick ? (event) => { if (event.key === 'Enter' || event.key === ' ') onRowClick(row) } : undefined}>{columns.map((column) => <td key={column.key}>{column.render ? column.render(row) : row[column.key]}</td>)}</tr>)}</tbody></table></div>
}

export function LoadingState({ label = 'Carregando registros…' }) { return <p className="ui-loading-state" role="status" aria-live="polite">{label}</p> }
export function ErrorState({ title = 'Não foi possível carregar os dados.', description, onRetry }) { return <div className="ui-error-state" role="alert"><strong>{title}</strong>{description && <p>{description}</p>}{onRetry && <Button variant="secondary" onClick={onRetry}>Tentar novamente</Button>}</div> }
export function EmptyState({ title, description, actionLabel, onAction }) { return <div className="ui-empty-state"><p className="ui-empty-kicker">SEM REGISTROS</p><h2>{title}</h2><p>{description}</p>{actionLabel && onAction && <Button variant="secondary" onClick={onAction}>{actionLabel}</Button>}</div> }
export function StatusIndicator({ children, tone = 'neutral' }) { return <span className={`ui-status ui-status-${tone}`}><span aria-hidden="true" />{children}</span> }
export function Pagination({ page, totalPages, onChange }) { if (totalPages <= 1) return null; return <nav className="ui-pagination" aria-label="Paginação"><Button variant="ghost" disabled={page <= 1} onClick={() => onChange(page - 1)}>Anterior</Button><span aria-live="polite">Página {page} de {totalPages}</span><Button variant="ghost" disabled={page >= totalPages} onClick={() => onChange(page + 1)}>Próxima</Button></nav> }
