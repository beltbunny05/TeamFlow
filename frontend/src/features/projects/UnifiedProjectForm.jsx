import { useEffect, useMemo, useState } from 'react'
import { IconChevronDown } from '@tabler/icons-react'
import { ErrorMessage } from '../../components/Feedback'
import { FormActions, FormHeading } from '../../components/FormActions'
import { FormField, Select } from '../../components/ui/Form'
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

export function UnifiedProjectForm({ mode = 'create', initialValue = EMPTY_UNIFIED_PROJECT, catalog = {}, catalogLoading, catalogError, saving, formError, onSubmit, onCancel }) {
  const [form, setForm] = useState(() => normalizeValue(initialValue))
  useEffect(() => setForm(normalizeValue(initialValue)), [initialValue])
  const [expanded, setExpanded] = useState(false)
  const teams = catalog.teams || []
  const employees = catalog.employees || []
  const duration = useMemo(() => inclusiveDuration(form.plannedStartDate, form.plannedEndDate), [form.plannedStartDate, form.plannedEndDate])
  const selectedTeams = form.participations.filter((item) => item.resourceType === 'TEAM')
  const selectedEmployees = form.participations.filter((item) => item.resourceType === 'EMPLOYEE')
  const update = (field, value) => setForm((current) => ({ ...current, [field]: value }))
  const toggleResource = (resourceType, resourceId) => setForm((current) => {
    const exists = current.participations.some((item) => item.resourceType === resourceType && item.resourceId === resourceId)
    if (exists) return { ...current, participations: current.participations.filter((item) => !(item.resourceType === resourceType && item.resourceId === resourceId)) }
    return { ...current, participations: [...current.participations, { resourceType, resourceId, startDate: current.plannedStartDate, endDate: current.plannedEndDate, periodMode: 'INHERITED' }] }
  })
  const updateParticipation = (resourceId, changes) => setForm((current) => ({ ...current, participations: current.participations.map((item) => item.resourceId === resourceId ? { ...item, ...changes } : item) }))
  const submit = (event) => { event.preventDefault(); onSubmit?.(toPayload(form)) }
  return <form className="form-layout unified-project-form" onSubmit={submit}>
    <FormHeading eyebrow={mode === 'create' ? 'NOVO PROJETO' : 'EDIÇÃO OPERACIONAL'} title={mode === 'create' ? 'Criar projeto' : 'Editar projeto'} description="O projeto e suas participações serão tratados como uma única intenção operacional." />
    {formError && <ErrorMessage>{formError}</ErrorMessage>}
    <div className="form-grid"><FormField label="Nome" required><input required maxLength="150" value={form.identification} onChange={(event) => update('identification', event.target.value)} /></FormField><FormField label="Localidade"><input value={form.localities[0]?.identification || ''} onChange={(event) => update('localities', [{ identification: event.target.value }])} /></FormField><FormField label="Duração"><input readOnly value={duration ? `${duration} dias de calendário` : 'Informe o período'} aria-label="Duração inclusiva" /></FormField></div>
    <div className="form-grid"><FormField label="Data inicial" required><input required type="date" value={form.plannedStartDate} onChange={(event) => update('plannedStartDate', event.target.value)} /></FormField><FormField label="Data final" required><input required type="date" value={form.plannedEndDate} onChange={(event) => update('plannedEndDate', event.target.value)} /></FormField><FormField label="Pessoas desejadas"><input min="0" type="number" value={form.desiredPeople} onChange={(event) => update('desiredPeople', event.target.value)} /></FormField></div>
    <fieldset className="resource-selection"><legend>Equipes</legend>{catalogLoading ? <p className="muted">Carregando equipes…</p> : teams.length === 0 ? <p className="muted">Nenhuma equipe cadastrada. O projeto pode ser salvo sem recursos.</p> : <div className="resource-options">{teams.map((resource) => <label key={resource.id}><input type="checkbox" checked={selectedTeams.some((item) => item.resourceId === resource.id)} onChange={() => toggleResource('TEAM', resource.id)} /> <span>{resource.identification}</span></label>)}</div>}</fieldset>
    <fieldset className="resource-selection"><legend>Funcionários individuais <span className="field-note">opcional</span></legend>{catalogLoading ? <p className="muted">Carregando funcionários…</p> : employees.length === 0 ? <p className="muted">Nenhum funcionário cadastrado.</p> : <div className="resource-options">{employees.map((resource) => <label key={resource.id}><input type="checkbox" checked={selectedEmployees.some((item) => item.resourceId === resource.id)} onChange={() => toggleResource('EMPLOYEE', resource.id)} /> <span>{resource.identification}</span></label>)}</div>}</fieldset>
    {form.participations.length > 0 && <fieldset className="resource-periods"><legend>Períodos das participações</legend>{form.participations.map((item) => <div className="participation-editor" key={`${item.resourceType}-${item.resourceId}`}><strong>{resourceName(item, teams, employees)}</strong><label>Modo<select value={item.periodMode} onChange={(event) => updateParticipation(item.resourceId, { periodMode: event.target.value, startDate: event.target.value === 'INHERITED' ? form.plannedStartDate : item.startDate, endDate: event.target.value === 'INHERITED' ? form.plannedEndDate : item.endDate })}><option value="INHERITED">Herdado do projeto</option><option value="CUSTOM">Personalizado</option></select></label>{item.periodMode === 'CUSTOM' && <div className="two-columns"><label>Início<input required type="date" value={item.startDate} onChange={(event) => updateParticipation(item.resourceId, { startDate: event.target.value })} /></label><label>Fim<input required type="date" value={item.endDate} onChange={(event) => updateParticipation(item.resourceId, { endDate: event.target.value })} /></label></div>}</div>)}</fieldset>}
    <button className="text-button" type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>Configurações adicionais <IconChevronDown size={15} aria-hidden="true" /></button>
    {expanded && <div className="form-group"><FormField label="Cliente"><input value={form.client} onChange={(event) => update('client', event.target.value)} /></FormField><FormField label="Descrição"><textarea rows="3" value={form.description} onChange={(event) => update('description', event.target.value)} /></FormField><FormField label="Prioridade"><input value={form.priority} onChange={(event) => update('priority', event.target.value)} /></FormField></div>}
    <FormActions saving={saving} onCancel={onCancel} />
  </form>
}

export function toPayload(form) { return { identification: form.identification.trim(), client: form.client || null, description: form.description || null, plannedStartDate: form.plannedStartDate, plannedEndDate: form.plannedEndDate, localities: (form.localities || []).filter((item) => item.identification?.trim()).map((item) => ({ identification: item.identification.trim() })), priority: form.priority || null, continuousExecution: Boolean(form.continuousExecution), desiredPeople: form.desiredPeople === '' ? null : Number(form.desiredPeople), participations: (form.participations || []).map(({ resourceType, resourceId, startDate, endDate, periodMode }) => ({ resourceType, resourceId, startDate: periodMode === 'INHERITED' ? form.plannedStartDate : startDate, endDate: periodMode === 'INHERITED' ? form.plannedEndDate : endDate, periodMode })) } }
export function normalizeValue(value = {}) { return { ...EMPTY_UNIFIED_PROJECT, ...value, localities: value.localities?.length ? value.localities.map((item) => ({ identification: item.identification || '' })) : [{ identification: '' }], participations: value.participations || [] } }
export function projectToUnifiedValue(project, participations = []) { return normalizeValue({ identification: project.identification || '', client: project.client || '', description: project.description || '', plannedStartDate: project.plannedStartDate || '', plannedEndDate: project.plannedEndDate || '', localities: project.localities || [], priority: project.priority || '', desiredPeople: project.desiredPeople ?? '', participations }) }
function resourceName(item, teams, employees) { return [...teams, ...employees].find((resource) => resource.id === item.resourceId)?.identification || 'Recurso indisponível' }
function inclusiveDuration(start, end) { if (!start || !end || start > end) return 0; return Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86400000) + 1 }
async function loadAllPages(baseUrl, path) { const items = []; let page = 0; let totalPages = 1; do { const result = await request(baseUrl, `${path}?page=${page}&size=100`); items.push(...(result.content || [])); totalPages = Number.isInteger(result.totalPages) ? result.totalPages : page + (result.content?.length === 100 ? 2 : 1); page += 1 } while (page < totalPages); return items }
