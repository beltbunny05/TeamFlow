import { forwardRef } from 'react'

export const Button = forwardRef(function Button({ variant = 'primary', loading = false, icon: Icon, children, disabled, type = 'button', ...props }, ref) {
  return (
    <button ref={ref} className={`ui-button ui-button-${variant}`} type={type} disabled={disabled || loading} aria-busy={loading || undefined} {...props}>
      {Icon && <Icon size={16} stroke={1.7} aria-hidden="true" />}
      <span>{loading ? 'Carregando…' : children}</span>
    </button>
  )
})

export const IconButton = forwardRef(function IconButton({ icon: Icon, label, tooltip = label, ...props }, ref) {
  return <button ref={ref} className="ui-icon-button" type="button" aria-label={label} title={tooltip} {...props}>{Icon && <Icon size={18} stroke={1.7} aria-hidden="true" />}</button>
})
