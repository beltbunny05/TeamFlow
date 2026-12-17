import { useEffect, useState } from 'react'
import { PageHeader } from '../../components/PageHeader'
import { EmptyState, ErrorMessage, LoadingState } from '../../components/Feedback'
import { FormHeading } from '../../components/FormActions'
import { ConfirmDialog } from '../../components/ui/Overlay'
import { PROJECT_API_URL } from '../../app/config'
import { request } from '../../services/httpClient'
import { createIdempotencyKey, createUnifiedProject, deleteUnifiedProject, resolveOperation, updateUnifiedProject } from '../../services/planningApi'
import { loadPlanningCatalog, projectEditMode, projectToUnifiedValue, UnifiedProjectForm } from './UnifiedProjectForm'

const EMPTY_PROJECT = { identification: '', client: '', description: '', plannedStartDate: '', plannedEndDate: '', localities: [{ identification: '' }], participations: [] }

export function ProjectPage({ initialAction, initialEntityId, contextualReturn = false }) {
  const [projects, setProjects] = useState([])
  const [selectedProject, setSelectedProject] = useState(null)
  const [form, setForm] = useState(EMPTY_PROJECT)
  const [editingId, setEditingId] = useState(null)
  const [view, setView] = useState('list')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [formError, setFormError] = useState('')
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [catalog, setCatalog] = useState({ teams: [], employees: [] })
  const [catalogLoading, setCatalogLoading] = useState(true)

  const loadProjects = async () => {
    setLoading(true)
    setError('')
    try {
      const result = await request(PROJECT_API_URL, '/projects')
      setProjects(result.content || [])
    } catch (loadError) {
      setError(loadError.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadProjects() }, [])
  useEffect(() => { let active = true; loadPlanningCatalog().then((value) => active && setCatalog(value)).catch((loadError) => active && setFormError(loadError.message)).finally(() => active && setCatalogLoading(false)); return () => { active = false } }, [])
  useEffect(() => {
    if (!initialEntityId) return undefined
    let active = true
    setLoading(true)
    request(PROJECT_API_URL, `/projects/${initialEntityId}`)
      .then((project) => { if (active) { setSelectedProject(project); setEditingId(null); setView('detail') } })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [initialEntityId])

  const startCreate = () => {
    setSelectedProject(null)
    setEditingId('new')
    setView('new')
    setForm({ ...EMPTY_PROJECT, localities: [{ identification: '' }], participations: [] })
    setFormError('')
  }

  useEffect(() => { if (initialAction === 'create') startCreate() }, [initialAction])

  const startEdit = (project) => {
    setEditingId(project.id)
    setSelectedProject(project)
    setView('edit')
    setForm(projectToUnifiedValue(project, project.participations || []))
    setFormError('')
  }

  const closeEditor = () => {
    const returningToDetail = editingId !== 'new' && selectedProject
    setEditingId(null)
    setFormError('')
    setView(returningToDetail ? 'detail' : 'list')
  }

  const saveProject = async (payload) => {
    setSaving(true)
    setFormError('')
    try {
      const idempotencyKey = createIdempotencyKey(editingId === 'new' ? 'create-project' : 'update-project')
      const result = editingId === 'new'
        ? await createUnifiedProject(payload, { idempotencyKey })
        : await updateUnifiedProject(editingId, { ...payload, mode: projectEditMode(selectedProject, payload), expectedProjectRevision: selectedProject?.revision ?? 0 }, { idempotencyKey, revision: selectedProject?.revision ?? 0 })
      const operation = await resolveOperation(result, { idempotencyKey })
      if (['FAILED', 'RECOVERY_REQUIRED', 'COMPENSATED'].includes(operation.status)) throw new Error(operation.errorMessage || 'A operação não foi concluída.')
      const persisted = operation.result || operation
      const projectId = editingId === 'new' ? persisted.project?.id || persisted.projectId || operation.projectId : editingId
      const refreshed = await request(PROJECT_API_URL, `/projects/${projectId}`)
      setSelectedProject(refreshed)
      setEditingId(null)
      setView('detail')
      await loadProjects()
    } catch (saveError) {
      setFormError(saveError.message)
    } finally {
      setSaving(false)
    }
  }

  const requestRemoveProject = () => {
    if (!selectedProject || deleting) return
    setFormError('')
    setDeleteDialogOpen(true)
  }

  const removeProject = async () => {
    if (!selectedProject || deleting) return
    setDeleting(true)
    setFormError('')
    try {
      const key = createIdempotencyKey('delete-project')
      const result = await deleteUnifiedProject(selectedProject.id, { idempotencyKey: key, revision: selectedProject.revision })
      const operation = await resolveOperation(result, { idempotencyKey: key })
      if (!['COMPLETED', 'SAVED', undefined].includes(operation.status)) throw new Error(operation.errorMessage || 'A exclusão exige recuperação.')
      setDeleteDialogOpen(false); setSelectedProject(null); setView('list'); await loadProjects()
    } catch (deleteError) { setFormError(deleteError.message) } finally { setDeleting(false) }
  }

  return (
    <section>
      <PageHeader title="Projetos" description="Organize projetos simultâneos, períodos e localidades." actionLabel="Novo projeto" onAction={startCreate} />
      {error && <ErrorMessage>{error}</ErrorMessage>}
      {view === 'list' && <div className="content-section">
          <div className="section-meta"><span>{projects.length} {projects.length === 1 ? 'projeto' : 'projetos'}</span></div>
          {loading ? <LoadingState label="Carregando projetos…" /> : projects.length === 0 ? (
            <EmptyState title="Nenhum projeto cadastrado" description="Cadastre o primeiro projeto para começar." actionLabel="Novo projeto" onAction={startCreate} />
          ) : <ProjectTable projects={projects} selectedId={selectedProject?.id} onSelect={(project) => { setSelectedProject(project); setEditingId(null); setView('detail') }} />}
        </div>}
      {view === 'detail' && selectedProject && <div className="content-section detail-page"><BackButton contextual={contextualReturn && Boolean(initialEntityId)} onClick={() => contextualReturn && initialEntityId ? window.history.back() : setView('list')} label={contextualReturn && initialEntityId ? 'Voltar ao planejamento' : 'Voltar para projetos'} /><ProjectDetails project={selectedProject} onEdit={() => startEdit(selectedProject)} onDelete={requestRemoveProject} /></div>}
      {(view === 'new' || view === 'edit') && <div className="content-section form-page"><BackButton onClick={closeEditor} /><UnifiedProjectForm mode={editingId === 'new' ? 'create' : 'edit'} initialValue={form} catalog={catalog} catalogLoading={catalogLoading} saving={saving} formError={formError} onSubmit={saveProject} onCancel={closeEditor} /></div>}
      <ConfirmDialog open={deleteDialogOpen} title="Excluir projeto" confirmLabel="Excluir projeto" loading={deleting} onClose={() => setDeleteDialogOpen(false)} onConfirm={removeProject} description={`O projeto “${selectedProject?.identification || ''}” será excluído logicamente. Os dados históricos serão preservados.`}>
        {selectedProject?.participations?.length > 0 && <p>{selectedProject.participations.length} participação(ões) associada(s) serão afetadas.</p>}
        {selectedProject?.transports?.length > 0 && <p>{selectedProject.transports.length} transporte(s) associado(s) foram identificados no contrato.</p>}
        {formError && <p className="ui-field-error" role="alert">{formError}</p>}
      </ConfirmDialog>
    </section>
  )
}

function ProjectTable({ projects, selectedId, onSelect }) {
  return <div className="table-wrap"><table><caption className="sr-only">Projetos cadastrados</caption><thead><tr><th scope="col">Projeto</th><th scope="col">Cliente</th><th scope="col">Período previsto</th><th scope="col">Localidades</th></tr></thead><tbody>{projects.map((project) => <tr key={project.id} className={selectedId === project.id ? 'is-selected' : ''} tabIndex="0" onClick={() => onSelect(project)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') onSelect(project) }}><th scope="row">{project.identification}</th><td>{project.client || '—'}</td><td>{formatPeriod(project)}</td><td>{project.localities?.length || 0}</td></tr>)}</tbody></table></div>
}

function ProjectDetails({ project, onEdit, onDelete }) {
  return <div className="detail-content"><div className="detail-header"><FormHeading eyebrow="DETALHES DO PROJETO" title={project.identification} /><div><button className="secondary-button" type="button" onClick={onEdit}>Editar projeto</button> <button className="text-button danger" type="button" onClick={onDelete}>Excluir projeto</button></div></div><dl className="facts-list"><div><dt>Início previsto</dt><dd>{project.plannedStartDate || 'Não informado'}</dd></div><div><dt>Término previsto</dt><dd>{project.plannedEndDate || 'Não informado'}</dd></div></dl>{project.client && <div className="detail-block"><h3>Cliente</h3><p className="muted">{project.client}</p></div>}<div className="detail-block"><h3>Descrição</h3><p className="muted">{project.description || 'Não informada.'}</p></div><DetailList title="Localidades" values={(project.localities || []).map((item) => item.identification)} empty="Nenhuma localidade informada." /></div>
}

function DetailList({ title, values = [], empty }) { return <div className="detail-block"><h3>{title}</h3>{values.length ? <ul className="value-list">{values.map((value) => <li key={value}>{value}</li>)}</ul> : <p className="muted">{empty}</p>}</div> }
function BackButton({ onClick, label = 'Voltar para projetos' }) { return <button className="back-button" type="button" onClick={onClick}>← {label}</button> }
function formatPeriod(project) { if (project.plannedStartDate && project.plannedEndDate) return `${project.plannedStartDate} — ${project.plannedEndDate}`; return project.plannedStartDate || project.plannedEndDate || 'Não informado' }
