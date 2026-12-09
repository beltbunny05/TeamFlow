import { Button } from './ui/Button'

export function FormActions({ saving, onCancel }) {
  return (
    <div className="form-actions">
      <Button variant="secondary" onClick={onCancel}>Cancelar</Button>
      <Button type="submit" loading={saving}>Salvar</Button>
    </div>
  )
}

export function FormHeading({ eyebrow, title, description }) {
  return (
    <div className="form-heading">
      <p className="eyebrow">{eyebrow}</p>
      <h2>{title}</h2>
      {description && <p className="form-description">{description}</p>}
    </div>
  )
}
