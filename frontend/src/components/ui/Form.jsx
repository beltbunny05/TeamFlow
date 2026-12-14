import { forwardRef, useId } from 'react'

export function FormField({ label, description, error, required, children, id }) {
  const generatedId = useId()
  const fieldId = id || generatedId
  const descriptionId = description ? `${fieldId}-description` : undefined
  const errorId = error ? `${fieldId}-error` : undefined
  const control = children && typeof children === 'object' ? { ...children, props: { ...children.props, id: children.props.id || fieldId, 'aria-describedby': [descriptionId, errorId, children.props['aria-describedby']].filter(Boolean).join(' ') || undefined, 'aria-invalid': error ? 'true' : undefined } } : children
  return <div className="ui-form-field"><label htmlFor={fieldId}>{label}{required && <span className="ui-required-mark" aria-hidden="true">*</span>}</label>{description && <p id={descriptionId} className="ui-field-description">{description}</p>}{control}{error && <p id={errorId} className="ui-field-error" role="alert">{error}</p>}</div>
}

export const Input = forwardRef(function Input(props, ref) { return <input ref={ref} {...props} /> })
export const Textarea = forwardRef(function Textarea(props, ref) { return <textarea ref={ref} {...props} /> })
export const Select = forwardRef(function Select({ children, ...props }, ref) { return <select ref={ref} {...props}>{children}</select> })
export const DateInput = forwardRef(function DateInput(props, ref) { return <input ref={ref} type="date" {...props} /> })
export const Checkbox = forwardRef(function Checkbox(props, ref) { return <input ref={ref} type="checkbox" {...props} /> })
export const Radio = forwardRef(function Radio(props, ref) { return <input ref={ref} type="radio" {...props} /> })
