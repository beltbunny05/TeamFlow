export { EmptyState, LoadingState } from './ui/DataDisplay'

export function ErrorMessage({ children }) {
  return <div className="ui-error-message" role="alert">{children}</div>
}
