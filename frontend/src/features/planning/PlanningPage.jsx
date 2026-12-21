import { useEffect, useRef, useState } from 'react'
import { IconPlus } from '@tabler/icons-react'
import { ErrorMessage } from '../../components/Feedback'
import { LoadingState } from '../../components/ui/DataDisplay'
import { Button } from '../../components/ui/Button'
import { ConfirmDialog, Modal } from '../../components/ui/Overlay'
import { DateInput, FormField, Input } from '../../components/ui/Form'
import { PROJECT_API_URL } from '../../app/config'
import { request } from '../../services/httpClient'
import { createIdempotencyKey, createUnifiedProject, deleteUnifiedProject, deleteDirectAllocation, deleteDirectTransport, isPendingOperation, resolveOperation, updateDirectAllocation, updateDirectTransport, updateUnifiedProject, waitForOperation } from '../../services/planningApi'
import { loadPlanningCatalog, projectEditMode, projectToUnifiedValue, UnifiedProjectForm } from '../projects/UnifiedProjectForm'
import { TimelinePanel } from './timeline/Timeline'

export function PlanningPage({ initialContext = null }) {
  const [catalog, setCatalog] = useState({ teams: [], employees: [] })
  const [catalogLoading, setCatalogLoading] = useState(true)
  const [catalogError, setCatalogError] = useState('')
  const [createMenuOpen, setCreateMenuOpen] = useState(false)
  const [projectModalOpen, setProjectModalOpen] = useState(false)
  const [projectModalMode, setProjectModalMode] = useState('create')
  const [projectFormValue, setProjectFormValue] = useState(null)
  const [editingProject, setEditingProject] = useState(null)
  const [loadingProject, setLoadingProject] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveState, setSaveState] = useState(null)
  const [error, setError] = useState('')
  const [timelineRefreshKey, setTimelineRefreshKey] = useState(0)
  const [timelineData, setTimelineData] = useState(null)
  const [focusProjectId, setFocusProjectId] = useState(null)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [transportModalOpen, setTransportModalOpen] = useState(false)
  const [transportForm, setTransportForm] = useState(null)
  const [transportDeleteTarget, setTransportDeleteTarget] = useState(null)
  const [transportDeleting, setTransportDeleting] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const createMenuRef = useRef(null)
  const createMenuCloseTimer = useRef(null)
  const pendingKey = useRef(null)
  const pendingOperationId = useRef(null)

  useEffect(() => {
    let active = true
    loadPlanningCatalog().then((value) => { if (active) { setCatalog(value); setCatalogError('') } }).catch((loadError) => { if (active) setCatalogError(loadError.message) }).finally(() => { if (active) setCatalogLoading(false) })
    return () => { active = false }
  }, [])
  useEffect(() => {
    if (!createMenuOpen) return undefined
    const outside = (event) => { if (!createMenuRef.current?.contains(event.target)) setCreateMenuOpen(false) }
    const escape = (event) => { if (event.key === 'Escape') setCreateMenuOpen(false) }
    document.addEventListener('pointerdown', outside); document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [createMenuOpen])
  useEffect(() => () => clearTimeout(createMenuCloseTimer.current), [])

  const saveProject = async (payload) => {
    const editing = projectModalMode === 'edit'
    const idempotencyKey = createIdempotencyKey(editing ? 'update-project' : 'create-project')
    pendingKey.current = idempotencyKey
    setSaving(true); setError(''); setSaveState('SAVING')
    try {
      const result = editing
        ? await updateUnifiedProject(editingProject.id, { ...payload, mode: projectEditMode(editingProject, payload), expectedProjectRevision: editingProject.revision }, { idempotencyKey, revision: editingProject.revision })
        : await createUnifiedProject(payload, { idempotencyKey })
      pendingOperationId.current = result?.id || null
      if (isPendingOperation(result)) setSaveState('PROCESSING')
      const finalResult = await resolveOperation(result, { idempotencyKey })
      const status = finalResult?.status
      if (status === 'COMPENSATED') throw new Error('A operação foi compensada e o projeto não foi concluído.')
      if (status === 'FAILED' || status === 'RECOVERY_REQUIRED') { setSaveState(status); throw new Error(finalResult.errorMessage || 'A operação exige recuperação no servidor.') }
      const createdProjectId = finalResult?.result?.project?.id || finalResult?.project?.id || finalResult?.result?.projectId || finalResult?.projectId
      setSaveState(finalResult.persistenceStatus || 'SAVED'); closeProjectModal(); if (!editing && createdProjectId) setFocusProjectId(createdProjectId); setTimelineRefreshKey((value) => value + 1)
    } catch (saveError) { if (saveError.name !== 'AbortError') { setError(saveError.message); setSaveState(saveError.code === 'OPERATION_POLL_TIMEOUT' ? 'PROCESSING' : null) } } finally { setSaving(false) }
  }
  const recoverPending = async () => {
    if (!pendingKey.current) return
    setSaving(true); setError(''); setSaveState('PROCESSING')
    try { const result = await waitForOperation({ operationId: pendingOperationId.current, idempotencyKey: pendingKey.current }); if (result.status === 'COMPLETED') { setSaveState(result.result?.persistenceStatus || 'SAVED'); setTimelineRefreshKey((value) => value + 1) } else { setSaveState(result.status); setError(result.errorMessage || 'A operação exige recuperação no servidor.') } } catch (recoveryError) { setError(recoveryError.message) } finally { setSaving(false) }
  }
  const openProject = () => { setCreateMenuOpen(false); setError(''); setSaveState(null); setProjectModalMode('create'); setProjectFormValue(null); setEditingProject(null); setProjectModalOpen(true) }
  const openAllocationEditor = async (allocation, timelineData) => {
    setError(''); setSaveState(null); setCreateMenuOpen(false); setLoadingProject(true); setProjectModalMode('edit'); setProjectModalOpen(true)
    try {
      const project = await request(PROJECT_API_URL, `/projects/${allocation.projectId}`)
      const allocations = (timelineData?.allocations || []).filter((item) => item.projectId === allocation.projectId)
      setEditingProject(project)
      setProjectFormValue(projectToUnifiedValue(project, project.participations?.length ? project.participations : allocations))
    } catch (loadError) {
      setProjectModalOpen(false); setError(loadError.message)
    } finally { setLoadingProject(false) }
  }
  const requestProjectDelete = async (project) => {
    try {
      const current = await request(PROJECT_API_URL, `/projects/${project.id}`)
      setDeleteTarget(current)
    } catch (loadError) { setError(loadError.message) }
  }
  const removeProject = async () => {
    if (!deleteTarget || deleting) return
    setDeleting(true); setError('')
    try {
      const key = createIdempotencyKey('delete-project')
      const result = await deleteUnifiedProject(deleteTarget.id, { idempotencyKey: key, revision: deleteTarget.revision })
      const operation = await resolveOperation(result, { idempotencyKey: key })
      if (!['COMPLETED', 'SAVED', undefined].includes(operation.status)) throw new Error(operation.errorMessage || 'A exclusão exige recuperação.')
      setDeleteTarget(null); setTimelineRefreshKey((value) => value + 1)
    } catch (deleteError) { setError(deleteError.message) } finally { setDeleting(false) }
  }
  const removeAllocation = async (allocation) => {
    if (!allocation?.id || allocation.revision == null) return
    setError('')
    try {
      const key = createIdempotencyKey('delete-participation')
      const result = await deleteDirectAllocation(allocation.id, { idempotencyKey: key, body: { expectedRevision: allocation.revision } })
      await resolveOperation(result, { idempotencyKey: key })
      setTimelineRefreshKey((value) => value + 1)
    } catch (removeError) { setError(removeError.message) }
  }
  const openTransportEditor = (transport) => {
    setError(''); setSaveState(null); setTransportForm({ ...transport, durationDays: transport.durationDays == null ? '' : String(transport.durationDays) }); setTransportModalOpen(true)
  }
  const saveTransport = async (event) => {
    event.preventDefault()
    if (!transportForm) return
    setSaving(true); setError(''); setSaveState('SAVING')
    try {
      const key = createIdempotencyKey('update-transport')
      const payload = {
        resourceType: transportForm.resourceType, resourceId: transportForm.resourceId,
        origin: transportForm.origin.trim(), destination: transportForm.destination.trim(),
        startDate: transportForm.startDate, durationDays: transportForm.durationDays === '' ? null : Number(transportForm.durationDays),
        expectedRevision: transportForm.revision,
        originProjectId: transportForm.originProjectId || null, destinationProjectId: transportForm.destinationProjectId || null,
      }
      const result = await updateDirectTransport(transportForm.id, payload, { idempotencyKey: key, revision: transportForm.revision })
      const finalResult = await resolveOperation(result, { idempotencyKey: key })
      if (['FAILED', 'RECOVERY_REQUIRED', 'COMPENSATED'].includes(finalResult?.status)) throw new Error(finalResult.errorMessage || 'O transporte exige recuperação.')
      setSaveState('SAVED'); setTransportModalOpen(false); setTransportForm(null); setTimelineRefreshKey((value) => value + 1)
    } catch (saveError) { setError(saveError.message); setSaveState(null) } finally { setSaving(false) }
  }
  const requestTransportCancel = (transport) => setTransportDeleteTarget(transport)
  const cancelTransport = async () => {
    if (!transportDeleteTarget || transportDeleting) return
    setTransportDeleting(true); setError('')
    try {
      const key = createIdempotencyKey('cancel-transport')
      const result = await deleteDirectTransport(transportDeleteTarget.id, { idempotencyKey: key, body: { expectedRevision: transportDeleteTarget.revision }, revision: transportDeleteTarget.revision })
      const finalResult = await resolveOperation(result, { idempotencyKey: key })
      if (['FAILED', 'RECOVERY_REQUIRED', 'COMPENSATED'].includes(finalResult?.status)) throw new Error(finalResult.errorMessage || 'O cancelamento exige recuperação.')
      setTransportDeleteTarget(null); setTimelineRefreshKey((value) => value + 1)
    } catch (cancelError) { setError(cancelError.message) } finally { setTransportDeleting(false) }
  }
  const persistTimelineMutations = async (commands) => {
    if (!commands?.length) return
    setError(''); setSaveState('SAVING')
    let completed = 0
    let persistenceStatus = 'SAVED'
    try {
      for (const command of commands) {
        const key = createIdempotencyKey(command.kind === 'project' ? 'timeline-project' : 'timeline-allocation')
        const result = command.kind === 'project'
          ? await updateUnifiedProject(command.target.id, { mode: command.mode, expectedProjectRevision: command.target.revision, plannedStartDate: command.startDate, plannedEndDate: command.endDate }, { idempotencyKey: key, revision: command.target.revision })
          : command.kind === 'allocation'
            ? await updateDirectAllocation(command.target.id, { projectId: command.target.projectId, resourceType: command.target.resourceType, resourceId: command.target.resourceId, startDate: command.startDate, endDate: command.endDate, periodMode: command.target.periodMode, expectedRevision: command.target.revision }, { idempotencyKey: key })
            : await updateDirectTransport(command.target.id, { resourceType: command.target.resourceType, resourceId: command.target.resourceId, origin: command.target.origin, destination: command.target.destination, startDate: command.startDate, durationDays: command.durationDays, originProjectId: command.target.originProjectId || null, destinationProjectId: command.target.destinationProjectId || null, expectedRevision: command.target.revision }, { idempotencyKey: key, revision: command.target.revision })
        const finalResult = await resolveOperation(result, { idempotencyKey: key })
        if (['FAILED', 'RECOVERY_REQUIRED', 'COMPENSATED'].includes(finalResult?.status)) throw new Error(finalResult.errorMessage || 'A operação de timeline exige recuperação.')
        const resultStatus = finalResult?.persistenceStatus || finalResult?.result?.persistenceStatus
        if (resultStatus) persistenceStatus = resultStatus
        completed += 1
      }
      setSaveState(persistenceStatus); setTimelineRefreshKey((value) => value + 1)
    } catch (mutationError) {
      setTimelineRefreshKey((value) => value + 1)
      const detail = completed ? ` ${completed} alteração(ões) foram confirmadas antes da falha.` : ''
      setSaveState(null); setError(`${mutationError.message}.${detail}`)
      throw mutationError
    }
  }
  const closeProjectModal = () => { if (saving) return; setProjectModalOpen(false); setProjectModalMode('create'); setProjectFormValue(null); setEditingProject(null) }
  const openModule = (hash) => { setCreateMenuOpen(false); window.location.hash = `${hash}?action=create` }
  const cancelClose = () => clearTimeout(createMenuCloseTimer.current)
  const scheduleClose = () => { cancelClose(); createMenuCloseTimer.current = setTimeout(() => setCreateMenuOpen(false), 500) }

  return <section className="planning-page">
    <div className="planning-toolbar"><div className="create-menu-wrap" ref={createMenuRef} onMouseEnter={cancelClose} onMouseLeave={scheduleClose}><Button icon={IconPlus} aria-haspopup="menu" aria-expanded={createMenuOpen} onClick={() => setCreateMenuOpen((value) => !value)}>Criar</Button>{createMenuOpen && <div className="create-menu" role="menu" aria-label="Criar novo registro"><button type="button" role="menuitem" onClick={openProject}>Novo projeto</button><button type="button" role="menuitem" onClick={() => openModule('#teams')}>Nova equipe</button><button type="button" role="menuitem" onClick={() => openModule('#employees')}>Novo funcionário</button></div>}</div></div>
    {error && <ErrorMessage>{error}</ErrorMessage>}{catalogError && <ErrorMessage>{catalogError}</ErrorMessage>}{saveState && <p className={saveState.includes('CONFLICT') || saveState.includes('PENDING') ? 'warning-message' : 'success-message'} role="status">{saveStateLabel(saveState)} {saveState === 'PROCESSING' && !saving && <button className="text-button" type="button" onClick={recoverPending}>Consultar operação</button>}</p>}
    <TimelinePanel initialContext={initialContext} refreshKey={timelineRefreshKey} focusProjectId={focusProjectId} onTimelineData={setTimelineData} onAllocationClick={openAllocationEditor} onProjectDelete={requestProjectDelete} onAllocationRemove={removeAllocation} onTransportEdit={openTransportEditor} onTransportCancel={requestTransportCancel} onTimelineMutation={persistTimelineMutations} />
    <Modal open={projectModalOpen} title={projectModalMode === 'edit' ? 'Editar projeto' : 'Novo projeto'} onClose={closeProjectModal}>{loadingProject ? <LoadingState label="Carregando projeto…" /> : <UnifiedProjectForm mode={projectModalMode} initialValue={projectFormValue || undefined} defaultReferenceDate={projectReferenceDate(timelineData)} catalog={catalog} catalogLoading={catalogLoading} catalogError={catalogError} saving={saving} formError={error} onSubmit={saveProject} onCancel={closeProjectModal} />}</Modal>
    <Modal open={transportModalOpen} title="Editar transporte" onClose={() => { if (!saving) { setTransportModalOpen(false); setTransportForm(null) } }}>
      <form className="transport-editor-form" onSubmit={saveTransport}>
        <FormField label="Origem" required><Input value={transportForm?.origin || ''} onChange={(event) => setTransportForm((current) => ({ ...current, origin: event.target.value }))} required /></FormField>
        <FormField label="Destino" required><Input value={transportForm?.destination || ''} onChange={(event) => setTransportForm((current) => ({ ...current, destination: event.target.value }))} required /></FormField>
        <FormField label="Data de saída" required><DateInput value={transportForm?.startDate || ''} onChange={(event) => setTransportForm((current) => ({ ...current, startDate: event.target.value }))} required /></FormField>
        <FormField label="Duração em dias" description="Deixe vazio para manter o transporte pendente."><Input type="number" min="1" step="1" value={transportForm?.durationDays ?? ''} onChange={(event) => setTransportForm((current) => ({ ...current, durationDays: event.target.value }))} /></FormField>
        <div className="ui-modal-actions"><Button variant="secondary" onClick={() => { setTransportModalOpen(false); setTransportForm(null) }} disabled={saving}>Cancelar</Button><Button type="submit" loading={saving}>Confirmar transporte</Button></div>
      </form>
    </Modal>
    <ConfirmDialog open={Boolean(deleteTarget)} title="Excluir projeto" confirmLabel="Excluir projeto" loading={deleting} onClose={() => setDeleteTarget(null)} onConfirm={removeProject} description={`O projeto “${deleteTarget?.identification || ''}” será excluído logicamente. Os dados históricos serão preservados.`} />
    <ConfirmDialog open={Boolean(transportDeleteTarget)} title="Cancelar transporte" confirmLabel="Cancelar transporte" loading={transportDeleting} onClose={() => setTransportDeleteTarget(null)} onConfirm={cancelTransport} description="O transporte será cancelado logicamente e permanecerá no histórico operacional." />
  </section>
}

function saveStateLabel(state) { return { SAVING: 'Salvando projeto…', PROCESSING: 'Processando no servidor. A operação continua sendo acompanhada.', SAVED: 'Projeto salvo.', SAVED_WITH_CONFLICTS: 'Projeto salvo com conflitos operacionais.', SAVED_WITH_PENDING: 'Projeto salvo com pendências operacionais.', SAVED_WITH_INCOMPLETE_EVALUATION: 'Projeto salvo; a avaliação operacional está incompleta.', COMPLETED: 'Projeto salvo.', RECOVERY_REQUIRED: 'A operação exige recuperação no servidor.', COMPENSATED: 'A operação foi compensada; nenhuma criação foi confirmada.' }[state] || `Estado da operação: ${state}` }

function projectReferenceDate(data) {
  const starts = (data?.projects || []).map((project) => project.plannedStartDate).filter(Boolean).filter((date) => !data?.from || !data?.to || (date >= data.from && date <= data.to)).sort()
  if (starts.length) return starts[0]
  const now = new Date()
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}-01`
}
