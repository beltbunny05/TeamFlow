import { useEffect, useMemo, useState } from 'react'
import { IconChevronDown, IconX } from '@tabler/icons-react'
import { ErrorMessage } from '../../components/Feedback'
import { FormActions } from '../../components/FormActions'
import { FormField } from '../../components/ui/Form'
import { IconButton } from '../../components/ui/Button'
import { TEAM_API_URL } from '../../app/config'
import { request } from '../../services/httpClient'

export const EMPTY_UNIFIED_PROJECT = {
  identification: '', client: '', description: '', plannedStartDate: '', plannedEndDate: '', localities: [{ identification: '' }],
  priority: '', continuousExecution: false, desiredPeople: '', participations: [],
}

export async function loadPlanningCatalog() {
  const [teams, employees] = await Promise.all([loadAllPages(TEAM_API_URL, '/teams'), loadAllPages(TEAM_API_URL, '/employees')])
  return { teams, employees }
}

export function UnifiedProjectForm({ mode = 'create', initialValue = EMPTY_UNIFIED_PROJECT, defaultReferenceDate, catalog = {}, catalogLoading, catalogError, saving, formError, onSubmit, onCancel }) {
  const [form, setForm] = useState(() => normalizeValue(initialValue))
  const [expanded, setExpanded] = useState(false)
  const [validationError, setValidationError] = useState('')
  useEffect(() => setForm(normalizeValue(initialValue)), [initialValue])
  const teams = catalog.teams || []
  const employees = catalog.employees || []
  const duration = useMemo(() => inclusiveDuration(form.plannedStartDate, form.plannedEndDate), [form.plannedStartDate, form.plannedEndDate])
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }))
  const addResource = (resourceType, resourceId) => setForm((current) => {
    if (current.participations.some((item) => item.resourceType === resourceType && item.resourceId === resourceId)) return current
    return { ...current, participations: [...current.participations, { resourceType, resourceId, startDate: current.plannedStartDate, endDate: current.plannedEndDate, periodMode: 'INHERITED' }] }
  })
  const removeResource = (resourceType, resourceId) => setForm((current) => ({ ...current, participations: current.participations.filter((item) => !(item.resourceType === resourceType && item.resourceId === resourceId)) }))
  const updateParticipation = (resourceType, resourceId, changes) => setForm((current) => ({ ...current, participations: current.participations.map((item) => item.resourceType === resourceType && item.resourceId === resourceId ? { ...item, ...changes } : item) }))
  const submit = (event) => {
    event.preventDefault()
    try { setValidationError(''); onSubmit?.(toPayload(form, defaultReferenceDate)) } catch (error) { setValidationError(error.message) }
  }
  const teamItems = form.participations.filter((item) => item.resourceType === 'TEAM')
  const employeeItems = form.participations.filter((item) => item.resourceType === 'EMPLOYEE')
  return <form className="form-layout unified-project-form" onSubmit={submit}>
    {(formError || validationError) && <ErrorMessage>{formError || validationError}</ErrorMessage>}{catalogError && <ErrorMessage>{catalogError}</ErrorMessage>}
    <div className="form-grid unified-primary-fields"><FormField label="Nome" required><input required maxLength="150" value={form.identification} onChange={(event) => update('identification', event.target.value)} /></FormField><FormField label="Localidade" description="Opcional"><input value={form.localities[0]?.identification || ''} onChange={(event) => update('localities', [{ identification: event.target.value }])} /></FormField></div>
    <div className="form-grid unified-period-fields"><FormField label="Data inicial" description="Opcional; o período padrão terá cinco dias"><input type="date" value={form.plannedStartDate} onChange={(event) => update('plannedStartDate', event.target.value)} /></FormField><FormField label="Data final" description="Opcional; o período padrão terá cinco dias"><input type="date" value={form.plannedEndDate} onChange={(event) => update('plannedEndDate', event.target.value)} /></FormField><div className="derived-field"><span>Duração</span><output>{duration ? `${duration} dias de calendário` : 'Definida ao salvar'}</output></div></div>
    <ResourcePicker label="Equipes" placeholder="Pesquisar equipes" resources={teams} selected={teamItems} loading={catalogLoading} empty="Nenhuma equipe cadastrada." onAdd={(id) => addResource('TEAM', id)} onRemove={(id) => removeResource('TEAM', id)} onUpdate={(id, changes) => updateParticipation('TEAM', id, changes)} />
    <ResourcePicker label="Funcionários individuais" placeholder="Pesquisar funcionários" resources={employees} selected={employeeItems} loading={catalogLoading} empty="Nenhum funcionário cadastrado." onAdd={(id) => addResource('EMPLOYEE', id)} onRemove={(id) => removeResource('EMPLOYEE', id)} onUpdate={(id, changes) => updateParticipation('EMPLOYEE', id, changes)} />
    <button className="unified-settings-toggle" type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}><span>Configurações adicionais</span><IconChevronDown size={16} aria-hidden="true" /></button>
    {expanded && <div className="form-group unified-settings"><FormField label="Quantidade desejada de funcionários"><input min="0" type="number" value={form.desiredPeople} onChange={(event) => update('desiredPeople', event.target.value)} /></FormField><FormField label="Cliente"><input value={form.client} onChange={(event) => update('client', event.target.value)} /></FormField><FormField label="Descrição"><textarea rows="3" value={form.description} onChange={(event) => update('description', event.target.value)} /></FormField><FormField label="Prioridade"><input value={form.priority} onChange={(event) => update('priority', event.target.value)} /></FormField></div>}
    <FormActions saving={saving} cancelVariant="auxiliary" onCancel={onCancel} />
  </form>
}

function ResourcePicker({ label, placeholder, resources, selected, loading, empty, onAdd, onRemove, onUpdate }) {
  const [query, setQuery] = useState('')
  const selectedIds = new Set(selected.map((item) => item.resourceId))
  const options = resources.filter((resource) => !selectedIds.has(resource.id) && resource.identification?.toLowerCase().includes(query.trim().toLowerCase()))
  return <section className="resource-picker" aria-label={label}><label htmlFor={`resource-search-${label}`}>{label}</label><input id={`resource-search-${label}`} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder={placeholder} aria-label={placeholder} />{loading ? <p className="muted">Carregando…</p> : <div className="resource-picker-options" role="listbox" aria-label={`Resultados de ${label}`}>{options.slice(0, 20).map((resource) => <button className="resource-option" key={resource.id} type="button" role="option" aria-selected="false" onClick={() => { onAdd(resource.id); setQuery('') }}>{resource.identification}</button>)}{options.length === 0 && <p className="muted">{resources.length === 0 ? empty : 'Nenhum recurso corresponde à pesquisa.'}</p>}</div>}{selected.length > 0 && <div className="selected-resources" aria-label={`${label} selecionados`}><p className="selected-resources-title">Selecionados</p>{selected.map((item) => <SelectedResource key={item.resourceId} item={item} resource={resources.find((resource) => resource.id === item.resourceId)} onRemove={onRemove} onUpdate={onUpdate} />)}</div>}</section>
}

function SelectedResource({ item, resource, onRemove, onUpdate }) {
  const name = resource?.identification || 'Recurso indisponível'
  return <div className="selected-resource"><div className="selected-resource-heading"><strong>{name}</strong><IconButton icon={IconX} label={`Remover ${name}`} tooltip={`Remover ${name}`} onClick={() => onRemove(item.resourceId)} /></div><label>Período<select value={item.periodMode} onChange={(event) => { const periodMode = event.target.value; onUpdate(item.resourceId, { periodMode, startDate: periodMode === 'INHERITED' ? item.startDate : item.startDate, endDate: periodMode === 'INHERITED' ? item.endDate : item.endDate }) }}><option value="INHERITED">Herdado do projeto</option><option value="CUSTOM">Personalizado</option></select></label>{item.periodMode === 'CUSTOM' && <div className="two-columns"><label>Início<input required type="date" value={item.startDate} onChange={(event) => onUpdate(item.resourceId, { startDate: event.target.value })} /></label><label>Fim<input required type="date" value={item.endDate} onChange={(event) => onUpdate(item.resourceId, { endDate: event.target.value })} /></label></div>}</div>
}

export function toPayload(form, defaultReferenceDate = firstDayOfCurrentMonth()) {
  const period = resolveProjectPeriod(form.plannedStartDate, form.plannedEndDate, defaultReferenceDate)
  return { identification: form.identification.trim(), client: form.client || null, description: form.description || null, plannedStartDate: period.startDate, plannedEndDate: period.endDate, localities: (form.localities || []).filter((item) => item.identification?.trim()).map((item) => ({ identification: item.identification.trim() })), priority: form.priority || null, continuousExecution: Boolean(form.continuousExecution), desiredPeople: form.desiredPeople === '' ? null : Number(form.desiredPeople), participations: (form.participations || []).map(({ resourceType, resourceId, startDate, endDate, periodMode }) => ({ resourceType, resourceId, startDate: periodMode === 'INHERITED' ? period.startDate : startDate, endDate: periodMode === 'INHERITED' ? period.endDate : endDate, periodMode })) }
}
export function resolveProjectPeriod(startDate, endDate, referenceDate = firstDayOfCurrentMonth()) {
  if (startDate && endDate) {
    if (startDate > endDate) throw new Error('A data final deve ser igual ou posterior à data inicial.')
    return { startDate, endDate }
  }
  if (startDate) return { startDate, endDate: addDaysIso(startDate, 4) }
  if (endDate) return { startDate: addDaysIso(endDate, -4), endDate }
  const start = referenceDate || firstDayOfCurrentMonth()
  return { startDate: start, endDate: addDaysIso(start, 4) }
}
function firstDayOfCurrentMonth() { const now = new Date(); return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01` }
function addDaysIso(value, days) { const date = new Date(`${value}T00:00:00Z`); date.setUTCDate(date.getUTCDate() + days); return date.toISOString().slice(0, 10) }
export function normalizeValue(value = {}) { return { ...EMPTY_UNIFIED_PROJECT, ...value, localities: value.localities?.length ? value.localities.map((item) => ({ identification: item.identification || '' })) : [{ identification: '' }], participations: value.participations || [] } }
export function projectToUnifiedValue(project, participations = []) { return normalizeValue({ identification: project.identification || '', client: project.client || '', description: project.description || '', plannedStartDate: project.plannedStartDate || '', plannedEndDate: project.plannedEndDate || '', localities: project.localities || [], priority: project.priority || '', desiredPeople: project.desiredPeople ?? '', participations }) }
export function projectEditMode(project, payload) {
  if (!project || (project.plannedStartDate === payload.plannedStartDate && project.plannedEndDate === payload.plannedEndDate)) return 'UPDATE'
  return 'RESIZE'
}
function inclusiveDuration(start, end) { if (!start || !end || start > end) return 0; return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1 }
async function loadAllPages(baseUrl, path) { const items = []; let page = 0; let totalPages = 1; do { const result = await request(baseUrl, `${path}?page=${page}&size=100`); items.push(...(result.content || [])); totalPages = Number.isInteger(result.totalPages) ? result.totalPages : page + (result.content?.length === 100 ? 2 : 1); page += 1 } while (page < totalPages); return items }
