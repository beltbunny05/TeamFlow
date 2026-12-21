import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconCalendarMonth,
  IconChevronDown,
  IconChevronLeft,
  IconChevronRight,
  IconCrosshair,
  IconEdit,
  IconExternalLink,
  IconFilter,
  IconMinus,
  IconMapPin,
  IconPlus,
  IconRefresh,
  IconSearch,
  IconTrash,
  IconTruck,
  IconUser,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react'
import { Button, IconButton } from '../../../components/ui/Button'
import { Select } from '../../../components/ui/Form'
import { EmptyState, ErrorState, LoadingState } from '../../../components/ui/DataDisplay'
import { Popover } from '../../../components/ui/Overlay'
import { PLANNING_API_URL } from '../../../app/config'
import { request } from '../../../services/httpClient'
import {
  compareDates,
  dateToGeometry,
  dateToX,
  dateRange,
  endOfMonth,
  generatePeriods,
  inclusiveDuration,
  addDays,
  differenceInDays,
  isValidIsoDate,
  isWeekend,
  startOfMonth,
  todayIso,
  transportGeometry,
  xToDate,
  PERIOD_SCALES,
  periodForDate,
  validateRange,
} from './index'
import './timeline.css'

const TIMEZONE = 'America/Sao_Paulo'
const DAY_WIDTH = 72
const MIN_DAY_WIDTH = 48
const MAX_DAY_WIDTH = 120
const MIN_RESOURCE_WIDTH = 180
const MAX_RESOURCE_WIDTH = 360
const PREFERENCE_KEY = 'teamflow.timeline.preferences'
const DENSITIES = {
  compact: { rowHeight: 30, barHeight: 30, padding: 0 },
  balanced: { rowHeight: 44, barHeight: 28, padding: 8 },
  spacious: { rowHeight: 60, barHeight: 36, padding: 12 },
}
const VIEWS = { projects: 'Projetos', teams: 'Equipes', employees: 'Funcionários' }
const PALETTE = [
  ['var(--project-blue-surface)', 'var(--project-blue-rail)'],
  ['var(--project-turquoise-surface)', 'var(--project-turquoise-rail)'],
  ['var(--project-violet-surface)', 'var(--project-violet-rail)'],
  ['var(--project-amber-surface)', 'var(--project-amber-rail)'],
  ['var(--project-green-surface)', 'var(--project-green-rail)'],
  ['var(--project-slate-surface)', 'var(--project-slate-rail)'],
  ['var(--project-magenta-surface)', 'var(--project-magenta-rail)'],
  ['var(--project-teal-surface)', 'var(--project-teal-rail)'],
]

function currentMonthRange() {
  const today = todayIso(TIMEZONE)
  return { from: startOfMonth(today), to: endOfMonth(today) }
}

function defaultPreferences() { return { density: 'compact', dayWidth: DAY_WIDTH, resourceWidth: 224 } }
function readPreferences(context = {}) {
  try {
    const stored = JSON.parse(window.localStorage.getItem(PREFERENCE_KEY) || '{}')
    const source = { ...stored, ...context }
    return {
      density: DENSITIES[source.density] ? source.density : 'compact',
      dayWidth: Number.isFinite(source.dayWidth) ? clamp(source.dayWidth, MIN_DAY_WIDTH, MAX_DAY_WIDTH) : DAY_WIDTH,
      resourceWidth: Number.isFinite(source.resourceWidth) ? clamp(source.resourceWidth, MIN_RESOURCE_WIDTH, MAX_RESOURCE_WIDTH) : 224,
    }
  } catch { return defaultPreferences() }
}
function clamp(value, min, max) { return Math.min(max, Math.max(min, value)) }

export function navigateToEntity(type, id, context) {
  if (!type || !id) return
  const params = new URLSearchParams({
    entityId: id,
    returnTo: 'planning',
    from: context.from,
    to: context.to,
    view: context.view,
    scale: context.scale,
    density: context.density,
    dayWidth: String(context.dayWidth),
    resourceWidth: String(context.resourceWidth),
    scrollLeft: String(Math.round(context.scrollLeft || 0)),
    scrollTop: String(Math.round(context.scrollTop || 0)),
  })
  if (context.customRange?.startDate) params.set('customStart', context.customRange.startDate)
  if (context.customRange?.endDate) params.set('customEnd', context.customRange.endDate)
  if (context.expanded?.length) params.set('expanded', context.expanded.join(','))
  const returnParams = new URLSearchParams(params)
  returnParams.delete('entityId')
  returnParams.delete('returnTo')
  window.history.pushState(null, '', `#planning?${returnParams.toString()}`)
  window.location.hash = `#${type}?${params.toString()}`
}

async function fetchTimeline({ from, to }, signal) {
  const query = new URLSearchParams({ from, to })
  return request(PLANNING_API_URL, `/planning/timeline?${query.toString()}`, { signal })
}

export function TimelinePanel({ fetcher = fetchTimeline, refreshKey = 0, initialContext = null, onAllocationClick, onProjectDelete, onAllocationRemove, onTransportEdit, onTransportCancel, onTransportLocate, onTimelineMutation, onTimelineData, focusProjectId }) {
  const initialRange = initialContext?.from && initialContext?.to ? { from: initialContext.from, to: initialContext.to } : currentMonthRange()
  const [range, setRange] = useState(initialRange)
  const [scale, setScale] = useState(() => initialContext?.scale || PERIOD_SCALES.MONTHLY)
  const [customRange, setCustomRange] = useState(() => ({ startDate: initialContext?.customStart || initialRange.from, endDate: initialContext?.customEnd || initialRange.to }))
  const [state, setState] = useState({ status: 'loading', data: null, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [preferences, setPreferences] = useState(() => readPreferences(initialContext || {}))
  const [view, setView] = useState(() => initialContext?.view || 'projects')
  const [expandedProjects, setExpandedProjects] = useState(() => new Set(initialContext?.expanded || []))
  const [searchQuery, setSearchQuery] = useState('')
  const [filters, setFilters] = useState({ conflicts: false, pending: false, withoutResources: false })
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [positionRequest, setPositionRequest] = useState(null)
  const scrollRef = useRef(null)
  const initialPositioned = useRef(Boolean(initialContext?.scrollLeft != null || initialContext?.scrollTop != null))

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setState((current) => ({ status: 'loading', data: current.data, error: '' }))
    fetcher(range, controller.signal)
      .then((data) => { if (current) { setState({ status: 'ready', data, error: '' }); onTimelineData?.(data) } })
      .catch((error) => {
        if (current && error.name !== 'AbortError') setState((current) => ({ status: 'error', data: current.data, error: error.message }))
      })
    return () => { current = false; controller.abort() }
  }, [attempt, fetcher, onTimelineData, range, refreshKey])

  useEffect(() => { window.localStorage.setItem(PREFERENCE_KEY, JSON.stringify(preferences)) }, [preferences])
  useEffect(() => {
    if (state.status !== 'ready' || !state.data || initialPositioned.current) return
    initialPositioned.current = true
    setPositionRequest({ date: chooseInitialDate(state.data, todayIso(TIMEZONE)), token: 'initial' })
  }, [state.data, state.status])

  useEffect(() => {
    if (!focusProjectId || state.status !== 'ready' || !state.data) return
    const project = (state.data.projects || []).find((item) => String(item.id) === String(focusProjectId))
    if (!project) return
    setPositionRequest({ date: project.plannedStartDate || state.data.from, token: `project-${focusProjectId}-${refreshKey}` })
  }, [focusProjectId, refreshKey, state.data, state.status])

  useEffect(() => {
    if (state.status !== 'ready' || !state.data || !scrollRef.current || !initialContext) return
    if (initialContext.scrollLeft != null) scrollRef.current.scrollLeft = initialContext.scrollLeft
    if (initialContext.scrollTop != null) scrollRef.current.scrollTop = initialContext.scrollTop
  }, [initialContext, state.data, state.status])

  const setPreference = (key, value) => setPreferences((current) => ({ ...current, [key]: value }))
  const locate = (date) => setPositionRequest({ date, token: `${date}-${Date.now()}` })
  const commitmentDate = state.data ? nearestCommitmentDate(state.data, todayIso(TIMEZONE)) : null
  const updateRange = (next) => setRange((current) => current.from === next.from && current.to === next.to ? current : next)
  const changeScale = (nextScale) => {
    setScale(nextScale)
    if (nextScale === PERIOD_SCALES.CUSTOM) {
      const next = { startDate: customRange.startDate, endDate: customRange.endDate }
      if (isValidIsoDate(next.startDate) && isValidIsoDate(next.endDate) && validateRange(next.startDate, next.endDate)) updateRange({ from: next.startDate, to: next.endDate })
      return
    }
    const next = periodForDate(range.from, nextScale)
    updateRange({ from: next.startDate, to: next.endDate })
  }
  const navigatePeriod = (direction) => {
    if (scale === PERIOD_SCALES.CUSTOM) {
      const duration = differenceInDays(range.to, range.from) + 1
      const nextStart = addDays(range.from, duration * direction)
      updateRange({ from: nextStart, to: addDays(nextStart, duration - 1) })
      setCustomRange({ startDate: nextStart, endDate: addDays(nextStart, duration - 1) })
      return
    }
    const anchor = addDays(range.from, direction < 0 ? -1 : differenceInDays(range.to, range.from) + 1)
    const next = periodForDate(anchor, scale)
    updateRange({ from: next.startDate, to: next.endDate })
  }
  const goToday = () => {
    const today = todayIso(TIMEZONE)
    if (scale === PERIOD_SCALES.CUSTOM) {
      const duration = differenceInDays(range.to, range.from) + 1
      const end = addDays(today, duration - 1)
      setCustomRange({ startDate: today, endDate: end }); updateRange({ from: today, to: end })
    } else {
      const next = periodForDate(today, scale)
      updateRange({ from: next.startDate, to: next.endDate })
    }
  }
  const updateCustomRange = (field, value) => {
    const next = { ...customRange, [field]: value }
    setCustomRange(next)
    if (isValidIsoDate(next.startDate) && isValidIsoDate(next.endDate) && compareDates(next.endDate, next.startDate) >= 0) updateRange({ from: next.startDate, to: next.endDate })
  }
  const customRangeError = scale === PERIOD_SCALES.CUSTOM && (!isValidIsoDate(customRange.startDate) || !isValidIsoDate(customRange.endDate) || compareDates(customRange.endDate, customRange.startDate) < 0)

  return <section className="timeline-panel" aria-labelledby="planning-timeline-title">
    <div className="timeline-panel-heading">
      <div>
        <h2 id="planning-timeline-title">{VIEWS[view]}</h2>
      </div>
    </div>
    <TimelineControls view={view} onViewChange={setView} preferences={preferences} onPreference={setPreference} onReset={() => setPreferences(defaultPreferences())} scale={scale} onScaleChange={changeScale} onPrevious={() => navigatePeriod(-1)} onNext={() => navigatePeriod(1)} onToday={goToday} onLocate={() => commitmentDate && locate(commitmentDate)} hasCommitment={Boolean(commitmentDate)} customRange={customRange} onCustomRangeChange={updateCustomRange} customRangeError={customRangeError} searchQuery={searchQuery} onSearchChange={setSearchQuery} filters={filters} filtersOpen={filtersOpen} onFiltersToggle={() => setFiltersOpen((value) => !value)} onFilterChange={(key) => setFilters((current) => ({ ...current, [key]: !current[key] }))} />
    {state.status === 'loading' && !state.data && <LoadingState label="Carregando timeline…" />}
    {state.status === 'error' && <ErrorState title="Não foi possível atualizar a timeline." description={state.error} onRetry={() => setAttempt((value) => value + 1)} />}
    {state.data && <TimelineView data={state.data} view={view} timezone={TIMEZONE} scale={scale} customRange={customRangeError ? { startDate: range.from, endDate: range.to } : customRange} density={preferences.density} dayWidth={preferences.dayWidth} resourceWidth={preferences.resourceWidth} expandedProjects={expandedProjects} onExpandedProjectsChange={setExpandedProjects} searchQuery={searchQuery} filters={filters} scrollRef={scrollRef} positionRequest={positionRequest} focusProjectId={focusProjectId} onResourceWidthChange={(value) => setPreference('resourceWidth', value)} onAllocationClick={onAllocationClick} onProjectDelete={onProjectDelete} onAllocationRemove={onAllocationRemove} onTransportEdit={onTransportEdit} onTransportCancel={onTransportCancel} onTransportLocate={onTransportLocate} onNavigateEntity={navigateToEntity} onTimelineMutation={onTimelineMutation} />}
    {state.status === 'loading' && state.data && <p className="timeline-refreshing" role="status">Atualizando planejamento…</p>}
  </section>
}

export function TimelineControls({ view = 'projects', onViewChange, preferences, onPreference, onReset, scale = PERIOD_SCALES.MONTHLY, onScaleChange, onPrevious, onNext, onToday, onLocate, hasCommitment = false, customRange, onCustomRangeChange, customRangeError, searchQuery = '', onSearchChange, filters = {}, filtersOpen, onFiltersToggle, onFilterChange }) {
  const scaleLabels = [[PERIOD_SCALES.WEEKLY, 'Semana'], [PERIOD_SCALES.MONTHLY, 'Mês'], [PERIOD_SCALES.QUARTERLY, 'Trimestre']]
  return <div className="timeline-controls" aria-label="Controles da timeline">
    <div className="timeline-control-group timeline-period-navigation">
      <IconButton icon={IconChevronLeft} label="Período anterior" onClick={onPrevious} />
      <IconButton icon={IconChevronRight} label="Próximo período" onClick={onNext} />
      <Button variant="secondary" onClick={onToday}>Hoje</Button>
      <Button variant="auxiliary" disabled={!hasCommitment} onClick={onLocate} icon={IconCrosshair}>Localizar compromisso</Button>
    </div>
    <div className="timeline-control-group timeline-scale-control" role="group" aria-label="Escala temporal">
      {scaleLabels.map(([id, label]) => <button key={id} type="button" className={scale === id ? 'is-active' : ''} aria-pressed={scale === id} onClick={() => onScaleChange?.(id)}>{label}</button>)}
      <button type="button" className={scale === PERIOD_SCALES.CUSTOM ? 'is-active' : ''} aria-pressed={scale === PERIOD_SCALES.CUSTOM} onClick={() => onScaleChange?.(PERIOD_SCALES.CUSTOM)}><IconCalendarMonth size={15} aria-hidden="true" />Personalizado</button>
    </div>
    {scale === PERIOD_SCALES.CUSTOM && <div className="timeline-custom-range" role="group" aria-label="Período personalizado"><label>De<input type="date" aria-label="Início do período personalizado" value={customRange.startDate} onChange={(event) => onCustomRangeChange?.('startDate', event.target.value)} /></label><span aria-hidden="true">—</span><label>Até<input type="date" aria-label="Fim do período personalizado" value={customRange.endDate} onChange={(event) => onCustomRangeChange?.('endDate', event.target.value)} /></label>{customRangeError && <span className="timeline-range-error" role="alert">Intervalo inválido</span>}</div>}
    <div className="timeline-control-group timeline-view-control"><div className="timeline-view-tabs" role="tablist" aria-label="Visão do planejamento">{Object.entries(VIEWS).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'is-active' : ''} onClick={() => onViewChange?.(id)}>{label}</button>)}</div></div>
    <div className="timeline-control-group timeline-search-control"><label className="sr-only" htmlFor="timeline-search">Buscar na timeline</label><IconSearch size={16} aria-hidden="true" /><input id="timeline-search" type="search" placeholder="Buscar" value={searchQuery} onChange={(event) => onSearchChange?.(event.target.value)} /></div>
    <div className="timeline-filter-wrap"><Button variant="ghost" icon={IconFilter} aria-expanded={filtersOpen} onClick={onFiltersToggle}>Filtros</Button><Popover open={filtersOpen} label="Filtros da timeline" onClose={onFiltersToggle}><fieldset><legend>Exibir</legend><label><input type="checkbox" checked={Boolean(filters.conflicts)} onChange={() => onFilterChange?.('conflicts')} /> Com conflitos</label><label><input type="checkbox" checked={Boolean(filters.pending)} onChange={() => onFilterChange?.('pending')} /> Com pendências</label><label><input type="checkbox" checked={Boolean(filters.withoutResources)} onChange={() => onFilterChange?.('withoutResources')} /> Sem recursos</label></fieldset></Popover></div>
    <div className="timeline-control-group timeline-density-control"><label htmlFor="timeline-density-select">Densidade</label><span className="timeline-select-wrap"><Select id="timeline-density-select" className="timeline-density-select" aria-label="Densidade vertical" value={preferences.density} onChange={(event) => onPreference('density', event.target.value)}><option value="compact">Compacta</option><option value="balanced">Equilibrada</option><option value="spacious">Espaçosa</option></Select><IconChevronDown className="timeline-select-indicator" size={16} aria-hidden="true" /></span></div>
    <div className="timeline-control-group timeline-zoom-control"><span>Zoom</span><IconButton icon={IconMinus} label="Diminuir zoom" onClick={() => onPreference('dayWidth', clamp(preferences.dayWidth - 8, MIN_DAY_WIDTH, MAX_DAY_WIDTH))} disabled={preferences.dayWidth <= MIN_DAY_WIDTH} /><span className="timeline-zoom-value">{preferences.dayWidth}px</span><IconButton icon={IconPlus} label="Aumentar zoom" onClick={() => onPreference('dayWidth', clamp(preferences.dayWidth + 8, MIN_DAY_WIDTH, MAX_DAY_WIDTH))} disabled={preferences.dayWidth >= MAX_DAY_WIDTH} /></div>
    <div className="timeline-control-group timeline-restore-control"><Button variant="ghost" onClick={onReset} icon={IconRefresh}>Restaurar</Button></div>
  </div>
}

export function TimelineView({ data, view = 'projects', timezone = TIMEZONE, scale = PERIOD_SCALES.MONTHLY, customRange, density = 'compact', dayWidth = DAY_WIDTH, resourceWidth = 224, expandedProjects: controlledExpandedProjects, onExpandedProjectsChange, searchQuery = '', filters = {}, scrollRef, positionRequest, focusProjectId, onResourceWidthChange, onAllocationClick, onProjectDelete, onAllocationRemove, onTransportEdit, onTransportCancel, onTransportLocate, onNavigateEntity, onTimelineMutation }) {
  const from = data?.from
  const to = data?.to
  const days = useMemo(() => (from && to ? dateRange(from, to) : []), [from, to])
  const periods = useMemo(() => (from && to ? generatePeriods({ from, to, scale: PERIOD_SCALES.MONTHLY }) : []), [from, to])
  const today = todayIso(timezone)
  const allocations = data?.allocations || []
  const transports = data?.transports || []
  const issues = data?.issues || []
  const densityConfig = DENSITIES[density] || DENSITIES.compact
  const rowData = useMemo(() => buildRows(view, data), [data, view])
  const visibleRows = useMemo(() => rowData.filter((row) => matchesFilters(row, searchQuery, filters, issues)), [filters, issues, rowData, searchQuery])
  const [localExpandedProjects, setLocalExpandedProjects] = useState(() => new Set())
  const expandedProjects = controlledExpandedProjects || localExpandedProjects
  const setExpandedProjects = onExpandedProjectsChange || setLocalExpandedProjects
  const [contextMenu, setContextMenu] = useState(null)
  const [selectedKeys, setSelectedKeys] = useState(() => new Set())
  const [hoveredConnectionKey, setHoveredConnectionKey] = useState(null)
  const [hoveredTransportId, setHoveredTransportId] = useState(null)
  const [interaction, setInteraction] = useState(null)
  const [mutationState, setMutationState] = useState(null)
  const interactionRef = useRef(null)
  const suppressClickRef = useRef(false)
  const autoScrollRef = useRef(null)
  const projectRowRefs = useRef(new Map())
  const transportRefs = useRef(new Map())
  const allocationRefs = useRef(new Map())
  const [connectionLines, setConnectionLines] = useState([])
  const [relationshipLines, setRelationshipLines] = useState([])
  const calculatedConnectionLines = useMemo(() => {
    if (view !== 'projects') return []
    const activeIds = new Set([...selectedKeys].filter((key) => key.startsWith('transport:')).map((key) => key.slice('transport:'.length)))
    return transports.filter((transport) => activeIds.has(String(transport.id)) || String(transport.id) === String(hoveredTransportId)).flatMap((transport) => {
      const originIndex = visibleRows.findIndex((row) => String(row.project?.id) === String(transport.originProjectId))
      const destinationIndex = visibleRows.findIndex((row) => String(row.project?.id) === String(transport.destinationProjectId))
      if (originIndex < 0 || destinationIndex < 0) return []
      return [{ id: transport.id, x1: dateToX(transport.startDate, { originDate: from, dayWidth }), y1: (originIndex + 0.5) * densityConfig.rowHeight, x2: dateToX(transport.arrivalDate || transport.startDate, { originDate: from, dayWidth }), y2: (destinationIndex + 0.5) * densityConfig.rowHeight }]
    })
  }, [dayWidth, densityConfig.rowHeight, from, hoveredTransportId, selectedKeys, transports, view, visibleRows])
  const renderRows = useMemo(() => visibleRows.flatMap((row) => {
    const rows = [row]
    if (view === 'projects' && row.kind === 'project' && expandedProjects.has(row.id)) rows.push(...row.children)
    return rows
  }), [expandedProjects, view, visibleRows])
  const relationshipTargets = useMemo(() => {
    if (view !== 'projects') return []
    const active = new Set()
    selectedKeys.forEach((key) => {
      const [kind, id] = key.split(':')
      if (kind === 'project') active.add(`project:${id}`)
      if (kind === 'allocation') active.add(`allocation:${id}`)
    })
    if (hoveredConnectionKey) active.add(hoveredConnectionKey)
    const projectIds = new Set([...active].filter((key) => key.startsWith('project:')).map((key) => key.slice(8)))
    const allocationIds = new Set([...active].filter((key) => key.startsWith('allocation:')).map((key) => key.slice(11)))
    allocations.forEach((allocation) => { if (allocationIds.has(String(allocation.id))) projectIds.add(String(allocation.projectId)) })
    const result = []
    ;(data?.projects || []).forEach((project) => {
      if (!projectIds.has(String(project.id))) return
      renderRows.filter((row) => row.kind === 'child' && String(row.project?.id) === String(project.id)).forEach((row) => {
        const allocation = row.allocations?.[0]
        if (allocation && (allocationIds.size ? allocationIds.has(String(allocation.id)) : projectIds.has(String(project.id)))) result.push({ projectId: project.id, allocationId: allocation.id })
      })
    })
    return result
  }, [allocations, data, hoveredConnectionKey, renderRows, selectedKeys, view])
  useEffect(() => {
    if (!focusProjectId || !data?.projects?.some((project) => String(project.id) === String(focusProjectId))) return
    setSelectedKeys(new Set([`project:${focusProjectId}`]))
  }, [data, focusProjectId])
  const gridStyle = { '--timeline-day-count': days.length, '--timeline-day-width': `${dayWidth}px`, '--timeline-track-width': `${days.length * dayWidth}px`, '--timeline-resource-width': `${resourceWidth}px` }
  const lastPositionToken = useRef(null)
  const handleAllocationClick = (allocation) => onAllocationClick?.(allocation, data)
  const handleContextMenu = (item, target) => {
    if (!target) return
    const rect = target.getBoundingClientRect()
    setContextMenu({ item, x: Math.min(rect.left, window.innerWidth - 280), y: Math.min(rect.bottom + 6, window.innerHeight - 260), target })
  }
  const targetDescriptors = useMemo(() => [...rowData.flatMap((row) => [
    ...(row.kind === 'project' && row.project ? [{ kind: 'project', id: row.project.id, project: row.project }] : []),
    ...(row.allocations || []).filter((allocation) => !allocation.isProjectBar).map((allocation) => ({ kind: 'allocation', id: allocation.id, allocation, projectId: allocation.projectId })),
    ...(row.children || []).flatMap((child) => (child.allocations || []).map((allocation) => ({ kind: 'allocation', id: allocation.id, allocation, projectId: allocation.projectId }))),
    ...(row.transports || []).filter((transport) => !transport.pending).map((transport) => ({ kind: 'transport', id: transport.id, transport })),
  ]), ...transports.filter((transport) => !transport.pending).map((transport) => ({ kind: 'transport', id: transport.id, transport }))], [rowData, transports])
  const selectionKey = (target) => `${target.kind}:${target.id}`
  const handleSelection = (target, row, event) => {
    const key = selectionKey(target)
    setSelectedKeys((current) => {
      const next = new Set(current)
      if (event.metaKey || event.ctrlKey) {
        const siblings = (row.allocations || []).filter((allocation) => !allocation.isProjectBar).map((allocation) => ({ kind: 'allocation', id: allocation.id }))
        const index = siblings.findIndex((item) => item.id === target.id)
        const anchor = [...current].map((value) => value.split(':')).find(([kind]) => kind === 'allocation')
        const anchorIndex = siblings.findIndex((item) => item.id === anchor?.[1])
        if (index >= 0 && anchorIndex >= 0) siblings.slice(Math.min(index, anchorIndex), Math.max(index, anchorIndex) + 1).forEach((item) => next.add(selectionKey(item)))
        else next.add(key)
      } else if (event.shiftKey) {
        next.has(key) ? next.delete(key) : next.add(key)
      }
      return next
    })
  }
  const targetsForInteraction = (target) => {
    const keys = selectedKeys.size ? new Set(selectedKeys) : new Set([selectionKey(target)])
    if (!keys.has(selectionKey(target))) keys.add(selectionKey(target))
    return targetDescriptors.filter((item) => keys.has(selectionKey(item)))
  }
  const startInteraction = (target, event, side = 'move') => {
    if (event.button !== 0 || mutationState === 'saving') return
    if (side !== 'move' && !selectedKeys.has(selectionKey(target))) return
    if (target.kind === 'transport' && (target.transport.pending || !target.transport.arrivalDate)) return
    const targets = targetsForInteraction(target)
    const scrollLeft = scrollRef?.current?.scrollLeft || 0
    const next = { mode: side === 'move' ? 'move' : 'resize', resizeEdge: side, target, targets, startX: event.clientX, pointerX: event.clientX, startScrollLeft: scrollLeft, deltaDays: 0, started: false, preview: null }
    interactionRef.current = next
    setInteraction(next)
  }
  const updateInteraction = (event) => {
    const current = interactionRef.current
    if (!current) return
    const scrollLeft = scrollRef?.current?.scrollLeft || 0
    const deltaX = event.clientX - current.startX + scrollLeft - current.startScrollLeft
    if (!current.started && Math.abs(deltaX) < 4) return
    event.preventDefault()
    const deltaDays = Math.round(deltaX / dayWidth)
    const next = { ...current, started: true, pointerX: event.clientX, deltaDays }
    interactionRef.current = next
    setInteraction(next)
    const bounds = scrollRef?.current?.getBoundingClientRect()
    const nearEdge = bounds && scrollRef.current && (event.clientX < bounds.left + 32 || event.clientX > bounds.right - 32)
    if (nearEdge && !autoScrollRef.current) {
      autoScrollRef.current = window.setInterval(() => {
        const active = interactionRef.current
        const currentBounds = scrollRef.current?.getBoundingClientRect()
        if (!active || !currentBounds || !scrollRef.current) return
        scrollRef.current.scrollLeft += active.pointerX < currentBounds.left + 32 ? -18 : 18
        updateInteraction({ clientX: active.pointerX, preventDefault: () => {} })
      }, 40)
    } else if (!nearEdge && autoScrollRef.current) {
      window.clearInterval(autoScrollRef.current); autoScrollRef.current = null
    }
  }
  const finishInteraction = async () => {
    const current = interactionRef.current
    if (!current) return
    if (autoScrollRef.current) { window.clearInterval(autoScrollRef.current); autoScrollRef.current = null }
    interactionRef.current = null
    setInteraction(null)
    if (!current.started || !current.deltaDays && current.mode === 'move') return
    suppressClickRef.current = true
    const commands = mutationCommands(current)
    if (!commands.length || !onTimelineMutation) return
    setMutationState('saving')
    try { await onTimelineMutation(commands); setMutationState('saved') } catch { setMutationState('error') } finally { window.setTimeout(() => setMutationState(null), 1200) }
  }
  const cancelInteraction = () => { interactionRef.current = null; setInteraction(null); if (autoScrollRef.current) { window.clearInterval(autoScrollRef.current); autoScrollRef.current = null } }
  const previewFor = (allocation, row) => previewAllocation(allocation, row, interaction)
  const transportPreviewFor = (transport) => previewTransport(transport, interaction)
  const handleTransportClick = (transport, target, event) => {
    const descriptor = { kind: 'transport', id: transport.id, transport }
    if (event.shiftKey || event.metaKey || event.ctrlKey) { event.preventDefault(); handleSelection(descriptor, { allocations: [] }, event); return }
    if (suppressClickRef.current) { suppressClickRef.current = false; return }
    setSelectedKeys(new Set([selectionKey(descriptor)]))
    if (onTransportEdit || onTransportCancel || onTimelineMutation) handleContextMenu({ transport }, target)
  }
  const handleBarClick = (item, row, target, event) => {
    const descriptor = item.isProjectBar ? { kind: 'project', id: row.project.id, project: row.project } : { kind: 'allocation', id: item.id, allocation: item, projectId: item.projectId }
    if (event.shiftKey || event.metaKey || event.ctrlKey) { event.preventDefault(); handleSelection(descriptor, row, event); return }
    if (suppressClickRef.current) { suppressClickRef.current = false; return }
    setSelectedKeys(new Set([selectionKey(descriptor)]))
    const canOpenContextMenu = onProjectDelete || onAllocationRemove || onTimelineMutation
    if (item.isProjectBar && canOpenContextMenu) handleContextMenu(row.project, target)
    else if (canOpenContextMenu) handleContextMenu({ allocation: item, project: row.project }, target)
    else handleAllocationClick(item)
  }
  useEffect(() => {
    if (!interaction) return undefined
    const move = (event) => updateInteraction(event)
    const up = () => finishInteraction()
    const escape = (event) => { if (event.key === 'Escape') { event.preventDefault(); cancelInteraction() } }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up, { once: true })
    window.addEventListener('keydown', escape)
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('keydown', escape) }
  })
  useEffect(() => () => { if (autoScrollRef.current) window.clearInterval(autoScrollRef.current) }, [])
  useEffect(() => {
    setExpandedProjects((current) => {
      const ids = new Set(rowData.filter((row) => row.kind === 'project').map((row) => row.id))
      const next = new Set([...current].filter((id) => ids.has(id)))
      return next.size === current.size ? current : next
    })
  }, [rowData])
  useEffect(() => {
    const activeIds = new Set([...selectedKeys].filter((key) => key.startsWith('transport:')).map((key) => key.slice('transport:'.length)))
    const visible = transports.filter((transport) => activeIds.has(String(transport.id)) || String(transport.id) === String(hoveredTransportId))
    if (!visible.length || view !== 'projects') { setConnectionLines([]); return undefined }
    const measure = () => {
      const body = scrollRef?.current?.querySelector('.timeline-body')
      if (!body) return
      const bodyRect = body.getBoundingClientRect()
      const next = visible.flatMap((transport) => {
        const origin = projectRowRefs.current.get(String(transport.originProjectId))
        const destination = projectRowRefs.current.get(String(transport.destinationProjectId))
        const marker = transportRefs.current.get(String(transport.id))
        const originIndex = visibleRows.findIndex((row) => String(row.project?.id) === String(transport.originProjectId))
        const destinationIndex = visibleRows.findIndex((row) => String(row.project?.id) === String(transport.destinationProjectId))
        if (originIndex < 0 || destinationIndex < 0) return []
        if (!origin || !destination || !marker) return [{ id: transport.id, x1: dateToX(transport.startDate, { originDate: from, dayWidth }), y1: (originIndex + 0.5) * densityConfig.rowHeight, x2: dateToX(transport.arrivalDate || transport.startDate, { originDate: from, dayWidth }), y2: (destinationIndex + 0.5) * densityConfig.rowHeight }]
        const originRect = origin.getBoundingClientRect(); const destinationRect = destination.getBoundingClientRect(); const markerRect = marker.getBoundingClientRect()
        const startX = markerRect.left - bodyRect.left + markerRect.width / 2
        return [{ id: transport.id, x1: startX, y1: originRect.top - bodyRect.top + originRect.height / 2, x2: startX, y2: destinationRect.top - bodyRect.top + destinationRect.height / 2 }]
      })
      setConnectionLines(next)
    }
    measure()
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    scrollRef?.current?.addEventListener('scroll', onResize)
    return () => { window.removeEventListener('resize', onResize); scrollRef?.current?.removeEventListener('scroll', onResize) }
  }, [data, hoveredTransportId, selectedKeys, scrollRef, view, dayWidth, density, resourceWidth, expandedProjects])

  useEffect(() => {
    if (view !== 'projects' || relationshipTargets.length === 0) { setRelationshipLines((current) => current.length ? [] : current); return undefined }
    const measure = () => {
      const body = scrollRef?.current?.querySelector('.timeline-body')
      if (!body) return
      const bodyRect = body.getBoundingClientRect()
      const lines = relationshipTargets.flatMap((relationship) => {
        const project = allocationRefs.current.get(`project:${relationship.projectId}`)
        const allocation = allocationRefs.current.get(`allocation:${relationship.allocationId}`)
        if (!project || !allocation) return []
        const projectRect = project.getBoundingClientRect()
        const allocationRect = allocation.getBoundingClientRect()
        const x1 = projectRect.right - bodyRect.left
        const y1 = projectRect.top - bodyRect.top + projectRect.height / 2
        const x2 = allocationRect.left - bodyRect.left
        const y2 = allocationRect.top - bodyRect.top + allocationRect.height / 2
        const midX = x1 + (x2 - x1) / 2
        return [{ id: `participation:${relationship.projectId}:${relationship.allocationId}`, points: `${x1},${y1} ${midX},${y1} ${midX},${y2} ${x2},${y2}` }]
      })
      setRelationshipLines((current) => {
        if (current.length === lines.length && current.every((line, index) => line.id === lines[index]?.id && line.points === lines[index]?.points)) return current
        return lines
      })
    }
    measure()
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    scrollRef?.current?.addEventListener('scroll', onResize)
    return () => { window.removeEventListener('resize', onResize); scrollRef?.current?.removeEventListener('scroll', onResize) }
  }, [density, relationshipTargets, resourceWidth, scrollRef, view, dayWidth, expandedProjects, renderRows])

  useEffect(() => {
    if (!positionRequest?.date || positionRequest.token === lastPositionToken.current || !scrollRef?.current || !from || !to) return
    lastPositionToken.current = positionRequest.token
    const target = clampDate(positionRequest.date, from, to)
    const available = Math.max(0, scrollRef.current.clientWidth - resourceWidth)
    scrollRef.current.scrollLeft = Math.max(0, resourceWidth + dateToX(target, { originDate: from, dayWidth }) - available / 2)
  }, [positionRequest, from, resourceWidth, scrollRef, to, dayWidth])

  const previousDimensions = useRef({ dayWidth, resourceWidth })
  useEffect(() => {
    const previous = previousDimensions.current
    if (scrollRef?.current && (previous.dayWidth !== dayWidth || previous.resourceWidth !== resourceWidth)) {
      const available = Math.max(0, scrollRef.current.clientWidth - previous.resourceWidth)
      const centerX = Math.max(0, scrollRef.current.scrollLeft - previous.resourceWidth + available / 2)
      const anchorDate = xToDate(centerX, { originDate: from, dayWidth: previous.dayWidth })
      const nextAvailable = Math.max(0, scrollRef.current.clientWidth - resourceWidth)
      scrollRef.current.scrollLeft = Math.max(0, resourceWidth + dateToX(clampDate(anchorDate, from, to), { originDate: from, dayWidth }) - nextAvailable / 2)
    }
    previousDimensions.current = { dayWidth, resourceWidth }
  }, [dayWidth, from, resourceWidth, scrollRef, to])

  if (!from || !to) return <EmptyState title="Timeline sem período" description="O planejamento retornado não contém um intervalo temporal válido." />
  return <div className="timeline-frame" data-source={data.source || 'CONFIRMED'} data-density={density}>
    <div ref={scrollRef} className="timeline-scroll" role="region" aria-label="Timeline de projetos" tabIndex="0">
      <div className="timeline-canvas" style={gridStyle}>
        <TimelineHeader days={days} periods={periods} today={today} resourceWidth={resourceWidth} onResourceWidthChange={onResourceWidthChange} />
        <div className="timeline-body" onClick={(event) => { if (!event.target.closest('.timeline-allocation') && !event.target.closest('.timeline-transport') && !event.target.closest('.timeline-pending-transport') && !event.target.closest('.timeline-expand-button')) setSelectedKeys(new Set()) }}>
          {(calculatedConnectionLines.length > 0 || connectionLines.length > 0 || relationshipLines.length > 0) && <svg className="timeline-connections" aria-hidden="true"><g>{(calculatedConnectionLines.length > 0 ? calculatedConnectionLines : connectionLines).map((line) => <g key={line.id}><line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} /><circle cx={line.x1} cy={line.y1} r="3" /><circle cx={line.x2} cy={line.y2} r="3" /></g>)}{relationshipLines.map((line) => <polyline key={line.id} points={line.points} />)}</g></svg>}
          {view === 'projects' && transports.filter((transport) => !transport.originProjectId).length > 0 && <TransportRow transports={transports.filter((transport) => !transport.originProjectId)} from={from} to={to} today={today} dayWidth={dayWidth} selectedKeys={selectedKeys} interaction={interaction} previewFor={transportPreviewFor} onTransportPointerDown={(transport, event, side) => startInteraction({ kind: 'transport', id: transport.id, transport }, event, side)} onTransportClick={handleTransportClick} onTransportHover={setHoveredTransportId} transportRefs={transportRefs} onTransportEdit={onTransportEdit} onTransportCancel={onTransportCancel} onTransportLocate={onTransportLocate} />}
          {renderRows.map((row) => <TimelineRow key={`${view}-${row.id}`} row={row} issues={issues} from={from} to={to} today={today} density={densityConfig} dayWidth={dayWidth} view={view} expanded={row.kind === 'project' && expandedProjects.has(row.id)} selectedKeys={selectedKeys} previewFor={previewFor} transportPreviewFor={transportPreviewFor} onToggle={() => setExpandedProjects((current) => { const next = new Set(current); next.has(row.id) ? next.delete(row.id) : next.add(row.id); return next })} onBarPointerDown={(item, event, side) => startInteraction(item.isProjectBar ? { kind: 'project', id: row.project.id, project: row.project } : { kind: 'allocation', id: item.id, allocation: item, projectId: item.projectId }, event, side)} onBarClick={(item, target, event) => handleBarClick(item, row, target, event)} onBarHover={setHoveredConnectionKey} onTransportPointerDown={(transport, event, side) => startInteraction({ kind: 'transport', id: transport.id, transport }, event, side)} onTransportClick={handleTransportClick} onTransportHover={setHoveredTransportId} projectRowRef={row.kind === 'project' ? (node) => { if (node) projectRowRefs.current.set(String(row.project.id), node); else projectRowRefs.current.delete(String(row.project.id)) } : undefined} allocationRefs={allocationRefs} transportRefs={transportRefs} onTransportEdit={onTransportEdit} onTransportCancel={onTransportCancel} onTransportLocate={onTransportLocate} />)}
          {visibleRows.length === 0 && <EmptyTimelineRow label={searchQuery || Object.values(filters).some(Boolean) ? 'resultado' : { projects: 'projeto', teams: 'equipe', employees: 'funcionário' }[view]} />}
          {visibleRows.length > 0 && <TimelineFillerRow />}
        </div>
      </div>
    </div>
    {selectedKeys.size > 0 && <div className="timeline-selection-status" role="status"><strong>{selectedKeys.size} selecionado(s)</strong><Button variant="ghost" onClick={() => setSelectedKeys(new Set())}>Limpar seleção</Button></div>}
    {mutationState === 'saving' && <p className="timeline-mutation-status" role="status">Salvando alteração da timeline…</p>}
    {mutationState === 'error' && <p className="timeline-mutation-status is-error" role="alert">A alteração não foi confirmada. A timeline será reconciliada.</p>}
    {contextMenu && <TimelineContextMenu menu={contextMenu} navigationContext={{ from, to, view, scale, customRange, density, dayWidth, resourceWidth, expanded: [...expandedProjects], scrollLeft: scrollRef?.current?.scrollLeft || 0, scrollTop: scrollRef?.current?.scrollTop || 0 }} onNavigateEntity={onNavigateEntity} onClose={() => setContextMenu(null)} onEdit={(item) => { setContextMenu(null); onAllocationClick?.(item.allocation || item, data) }} onDeleteProject={(project) => { setContextMenu(null); onProjectDelete?.(project) }} onRemoveAllocation={(allocation) => { setContextMenu(null); onAllocationRemove?.(allocation) }} onTransportEdit={(transport) => { setContextMenu(null); onTransportEdit?.(transport) }} onTransportCancel={(transport) => { setContextMenu(null); onTransportCancel?.(transport) }} onTransportLocate={(transport, side) => { setContextMenu(null); const date = side === 'destination' ? (transport.arrivalDate || transport.startDate) : transport.startDate; if (date) setPositionRequest({ date, token: `transport-${transport.id}-${side}-${Date.now()}` }); onTransportLocate?.(transport, side) }} />}
    <p className="timeline-caption"><span className="timeline-caption-icon" aria-hidden="true" /> {days.length} dias · visão {VIEWS[view].toLowerCase()} · operação direta · timezone de referência: {timezone}</p>
  </div>
}

function TimelineHeader({ days, periods, today, resourceWidth, onResourceWidthChange }) {
  return <div className="timeline-calendar-header">
    <div className="timeline-resource-header"><span>Projetos</span>{onResourceWidthChange && <TimelineColumnResizer value={resourceWidth} onChange={onResourceWidthChange} />}</div>
    <div className="timeline-header-track">
      <div className="timeline-months" aria-hidden="true">{periods.map((period) => <div key={period.startDate} className="timeline-month" style={{ gridColumn: `span ${inclusiveDuration(period.startDate, period.endDate)}` }}>{formatMonth(period.startDate)}</div>)}</div>
      <div className="timeline-days" aria-label="Dias do calendário">{days.map((day) => <div key={day} className={`timeline-day ${isWeekend(day) ? 'is-weekend' : ''} ${day === today ? 'is-today' : ''}`}><span>{day.slice(8)}</span><small>{weekday(day)}</small></div>)}</div>
    </div>
  </div>
}

function TimelineRow({ row, issues, from, to, today, density, dayWidth, view, expanded, selectedKeys, previewFor, transportPreviewFor, onToggle, onBarPointerDown, onBarClick, onBarHover, onTransportPointerDown, onTransportClick, onTransportHover, projectRowRef, allocationRefs, transportRefs }) {
  const displayedAllocations = row.allocations.map((allocation) => previewFor?.(allocation, row) || allocation)
  const positioned = layoutAllocations(displayedAllocations, from, to, dayWidth)
  const rowHeight = Math.max(density.rowHeight, positioned.lanes * density.barHeight + density.padding * 2)
  const projectBarVisible = positioned.items.some(({ allocation }) => allocation.isProjectBar)
  const showColumnConflict = row.kind === 'project' && row.hasConflict && !projectBarVisible
  return <div ref={projectRowRef} className="timeline-row" style={{ '--timeline-row-height': `${rowHeight}px` }}>
    <div className={`timeline-resource-cell ${row.kind === 'child' ? 'is-child-resource' : ''}`}>
      <strong>{row.kind === 'project' && row.canExpand && <button className="timeline-expand-button" type="button" aria-label={`${expanded ? 'Recolher' : 'Expandir'} recursos`} aria-expanded={expanded} onClick={onToggle}>{expanded ? <IconChevronDown size={15} /> : <IconChevronDown className="is-collapsed" size={15} />}</button>}{row.kind === 'child' && <span className="timeline-child-marker" aria-hidden="true">↳</span>}<span className="timeline-resource-label" tabIndex={row.tooltip ? 0 : undefined} title={row.tooltip || undefined} aria-label={row.tooltip ? `${row.label}. ${row.tooltip}` : undefined}>{row.label}</span>{showColumnConflict && <IconAlertTriangle className="timeline-row-conflict" size={13} aria-label="Conflito no projeto" />}</strong>
      {row.secondary && <span className="timeline-resource-summary">{row.secondary}</span>}
      {row.unavailability?.map((item) => <span className="timeline-unavailability-label" key={`${item.startDate}-${item.endDate}`}>Indisponível: {item.startDate} → {item.endDate}</span>)}
      {row.kind === 'project' && row.hasNoResources && <span className="timeline-pending-label"><IconAlertTriangle size={12} /> Sem recursos associados</span>}
      {row.allocations.length === 0 && row.kind !== 'project' && <span className="timeline-muted">Sem alocação no período</span>}
    </div>
    <div className="timeline-track" aria-label={`${VIEWS[view]} ${row.label}`}>
      {todayWithin(today, from, to) && <div className="timeline-today-line" style={{ left: dateToX(today, { originDate: from, dayWidth }) }} aria-hidden="true" />}
      {row.unavailability?.map((item) => <UnavailableBar key={`unavailable-${item.startDate}-${item.endDate}`} item={item} from={from} to={to} dayWidth={dayWidth} />)}
      {row.transports?.map((transport) => <TransportMarker key={transport.id} transport={transportPreviewFor?.(transport) || transport} originalTransport={transport} from={from} to={to} dayWidth={dayWidth} selected={selectedKeys?.has(`transport:${transport.id}`)} preview={Boolean(transportPreviewFor?.(transport))} onPointerDown={onTransportPointerDown} onClick={onTransportClick} onHover={onTransportHover} markerRef={(node) => { if (node) transportRefs?.current.set(String(transport.id), node); else transportRefs?.current.delete(String(transport.id)) }} />)}
      {positioned.items.map(({ allocation, geometry, lane }) => {
        const original = row.allocations.find((item) => item.id === allocation.id) || allocation
        const key = original.isProjectBar ? `project:${row.project?.id}` : `allocation:${original.id}`
        const isPreview = original.startDate !== allocation.startDate || original.endDate !== allocation.endDate
        return <AllocationBar key={`${view}-${allocation.id}`} allocation={allocation} geometry={geometry} lane={lane} conflict={hasConflict(original, issues)} pending={row.kind === 'project' && row.hasNoResources} density={density} displayName={allocation.displayName} selected={selectedKeys?.has(key)} preview={isPreview} barRef={(node) => { const refKey = allocation.isProjectBar ? `project:${row.project?.id}` : `allocation:${allocation.id}`; if (node) allocationRefs?.current.set(refKey, node); else allocationRefs?.current.delete(refKey) }} onHover={(keyValue) => onBarHover?.(keyValue)} onPointerDown={(item, event, side) => onBarPointerDown?.(original, event, side)} onClick={(item, target, event) => onBarClick?.(original, target, event)} />
      })}
    </div>
  </div>
}

function EmptyTimelineRow({ label }) {
  return <div className="timeline-empty-row"><div className="timeline-resource-cell"><strong>Nenhum {label.toLowerCase()} no período</strong><span>Use Criar para iniciar um compromisso.</span></div><div className="timeline-track"><span className="timeline-empty-track-label">Calendário disponível para novos compromissos</span></div></div>
}

function TimelineFillerRow() {
  return <div className="timeline-filler-row" aria-hidden="true"><div className="timeline-resource-cell" /><div className="timeline-track" /></div>
}

function TransportRow({ transports, from, to, today, dayWidth, selectedKeys, previewFor, onTransportPointerDown, onTransportClick, onTransportHover, transportRefs }) {
  return <div className="timeline-row timeline-transport-row">
    <div className="timeline-resource-cell"><strong><IconTruck size={16} aria-hidden="true" /> Transportes</strong><span>Confirmados e pendências</span></div>
    <div className="timeline-track" aria-label="Transportes do período">
      {todayWithin(today, from, to) && <div className="timeline-today-line" style={{ left: dateToX(today, { originDate: from, dayWidth }) }} aria-hidden="true" />}
      {transports.map((transport) => <TransportMarker key={transport.id} transport={previewFor?.(transport) || transport} originalTransport={transport} from={from} to={to} dayWidth={dayWidth} selected={selectedKeys?.has(`transport:${transport.id}`)} preview={Boolean(previewFor?.(transport))} onPointerDown={onTransportPointerDown} onClick={onTransportClick} onHover={onTransportHover} markerRef={(node) => { if (node) transportRefs?.current.set(String(transport.id), node); else transportRefs?.current.delete(String(transport.id)) }} />)}
    </div>
  </div>
}

function AllocationBar({ allocation, geometry, lane, conflict, pending, density, displayName, selected, preview, barRef, onHover, onPointerDown, onClick }) {
  const [surface, rail] = projectColor(allocation.projectId)
  const label = `${displayName || 'Compromisso'} · ${allocation.startDate} a ${allocation.endDate} · ${inclusiveDuration(allocation.startDate, allocation.endDate)} dias · ${translateStatus(allocation.status)}`
  return <button ref={barRef} type="button" className={`timeline-allocation ${allocation.isProjectBar ? 'is-project-bar' : ''} ${pending ? 'is-pending' : ''} ${conflict ? 'is-conflict' : ''} ${selected ? 'is-selected' : ''} ${preview ? 'is-preview' : ''}`} onPointerDown={(event) => onPointerDown?.(allocation, event, event.target.closest('[data-resize-handle]')?.dataset.resizeHandle || 'move')} onClick={(event) => onClick?.(allocation, event.currentTarget, event)} onMouseEnter={() => onHover?.(`${allocation.isProjectBar ? 'project' : 'allocation'}:${allocation.isProjectBar ? allocation.projectId : allocation.id}`)} onMouseLeave={() => onHover?.(null)} onFocus={() => onHover?.(`${allocation.isProjectBar ? 'project' : 'allocation'}:${allocation.isProjectBar ? allocation.projectId : allocation.id}`)} onBlur={() => onHover?.(null)} title={preview ? `${label} · prévia` : label} aria-label={label} data-allocation-id={allocation.id} style={{ left: geometry.x, width: geometry.width, top: density.padding + lane * density.barHeight, '--allocation-surface': surface, '--allocation-rail': rail, '--timeline-bar-height': `${density.barHeight}px` }}>
    <span className="timeline-allocation-rail" aria-hidden="true" />
    <span className="timeline-allocation-content">{conflict && <IconAlertTriangle size={13} aria-label="Conflito" />}{!allocation.isProjectBar && <IconUser className="timeline-participation-icon" size={13} aria-hidden="true" />}<span>{displayName || translateStatus(allocation.status)}</span>{preview && <small className="timeline-preview-dates">{allocation.startDate} → {allocation.endDate}</small>}</span>
    <span className="timeline-resize-handle is-start" data-resize-handle="resize-start" aria-hidden="true" />
    <span className="timeline-resize-handle is-end" data-resize-handle="resize-end" aria-hidden="true" />
  </button>
}

function UnavailableBar({ item, from, to, dayWidth }) {
  const geometry = safeGeometry(item.startDate, item.endDate, from, to, dayWidth)
  if (!geometry) return null
  return <span className="timeline-unavailability" style={{ left: geometry.x, width: geometry.width }} title={`Indisponibilidade: ${item.startDate} a ${item.endDate}`} aria-label={`Indisponibilidade: ${item.startDate} a ${item.endDate}`} />
}

function TransportMarker({ transport, originalTransport = transport, from, to, dayWidth, selected, preview, onPointerDown, onClick, onHover, markerRef }) {
  const pending = transport.pending === true || transport.durationDays == null || transport.arrivalDate == null
  const conflict = transport.status === 'CONFLICT' || transport.status === 'BLOCKING' || transport.conflict === true
  const label = pending ? `Transporte pendente: ${transport.origin || 'origem não informada'} para ${transport.destination || 'destino não informado'}` : `Transporte: ${transport.origin} para ${transport.destination}, ${transport.durationDays} dias`
  const common = { ref: markerRef, onPointerDown: (event) => onPointerDown?.(originalTransport, event, event.target.closest('[data-resize-handle]')?.dataset.resizeHandle || 'move'), onClick: (event) => onClick?.(originalTransport, event.currentTarget, event), onMouseEnter: () => onHover?.(originalTransport.id), onMouseOver: () => onHover?.(originalTransport.id), onMouseLeave: () => onHover?.(null), onFocus: () => onHover?.(originalTransport.id), onBlur: () => onHover?.(null), title: preview ? `${label} · prévia` : label, 'aria-label': label, 'data-transport-id': originalTransport.id }
  if (!transport.startDate) return <button type="button" className={`timeline-pending-transport timeline-pending-outside ${selected ? 'is-selected' : ''}`} {...common}><IconTruck size={15} /> Pendente</button>
  const normalized = transportGeometry(transport, { originDate: from, dayWidth, visibleStartDate: from, visibleEndDate: to }, dateToGeometry)
  if (normalized.pending) {
    return <button type="button" className={`timeline-pending-transport ${selected ? 'is-selected' : ''}`} style={{ left: dateToX(transport.startDate, { originDate: from, dayWidth }) }} {...common}><IconTruck size={15} /></button>
  }
  if (!normalized.geometry) return null
  return <button type="button" className={`timeline-transport ${conflict ? 'is-conflict' : ''} ${selected ? 'is-selected' : ''} ${preview ? 'is-preview' : ''}`} style={{ left: normalized.geometry.x, width: normalized.geometry.width }} {...common}><IconTruck size={14} /> <span>{transport.durationDays}d</span><span className="timeline-resize-handle is-start" data-resize-handle="resize-start" aria-hidden="true" /><span className="timeline-resize-handle is-end" data-resize-handle="resize-end" aria-hidden="true" /></button>
}

function layoutAllocations(allocations, from, to, dayWidth) {
  const items = allocations.map((allocation) => ({ allocation, geometry: safeGeometry(allocation.startDate, allocation.endDate, from, to, dayWidth) })).filter((item) => item.geometry).sort((left, right) => left.geometry.x - right.geometry.x || left.geometry.width - right.geometry.width || String(left.allocation.id).localeCompare(String(right.allocation.id)))
  const laneEnds = []
  items.forEach((item) => {
    let lane = laneEnds.findIndex((end) => end <= item.geometry.x)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = item.geometry.x + item.geometry.width
    item.lane = lane
  })
  return { items, lanes: laneEnds.length }
}

function buildRows(view, data) {
  const allocations = data?.allocations || []
  const projects = data?.projects || []
  const teams = data?.teams || []
  const employees = data?.employees || []
  const projectNames = new Map(projects.map((item) => [item.id, item.identification]))
  const teamNames = new Map(teams.map((item) => [item.id, item.identification]))
  const employeeNames = new Map(employees.map((item) => [item.id, item.identification]))
  const byProject = new Map()
  const byTeam = new Map()
  const byEmployee = new Map()
  const conflictProjects = new Set((data?.issues || []).filter((issue) => issue.severity === 'ALERT').map((issue) => issue.projectId).filter(Boolean))
  allocations.forEach((allocation) => {
    pushGrouped(byProject, allocation.projectId, allocation)
    if (allocation.resourceType === 'TEAM') {
      pushGrouped(byTeam, allocation.resourceId, allocation)
      const memberIds = allocation.memberIds || []
      memberIds.forEach((employeeId) => pushGroupedUnique(byEmployee, employeeId, allocation))
    }
    if (allocation.resourceType === 'EMPLOYEE') pushGroupedUnique(byEmployee, allocation.resourceId, allocation)
  })
  if (view === 'teams') return teams.map((team) => ({
    id: team.id,
    label: team.identification || 'Equipe sem identificação',
    secondary: `${team.employeeIds?.length || 0} integrantes`,
    tooltip: `${team.employeeIds?.length || 0} integrantes`,
    allocations: (byTeam.get(team.id) || []).map((allocation) => ({ ...allocation, displayName: projectNames.get(allocation.projectId) || 'Projeto não identificado' })),
    transports: (data.transports || []).filter((transport) => transport.resourceType === 'TEAM' && transport.resourceId === team.id),
    unavailability: [],
  }))
  if (view === 'employees') return employees.map((employee) => ({
    id: employee.id,
    label: employee.identification || 'Funcionário sem identificação',
    secondary: [employee.primaryRole, employee.initialLocation].filter(Boolean).join(' · '),
    tooltip: [employee.primaryRole, employee.initialLocation].filter(Boolean).join(' · '),
    allocations: (byEmployee.get(employee.id) || []).map((allocation) => ({ ...allocation, displayName: projectNames.get(allocation.projectId) || 'Projeto não identificado' })),
    transports: (data.transports || []).filter((transport) => transport.resourceType === 'EMPLOYEE' && transport.resourceId === employee.id),
    unavailability: employee.unavailability || [],
  }))
  return projects.map((project) => {
    const projectAllocations = (byProject.get(project.id) || []).map((allocation) => ({ ...allocation, displayName: allocation.resourceType === 'TEAM' ? teamNames.get(allocation.resourceId) : employeeNames.get(allocation.resourceId) }))
    const fallbackStart = projectAllocations.map((item) => item.startDate).sort()[0]
    const fallbackEnd = projectAllocations.map((item) => item.endDate).sort().at(-1)
    const mainStart = project.plannedStartDate || fallbackStart
    const mainEnd = project.plannedEndDate || fallbackEnd
    const legacyFlat = !project.plannedStartDate || !project.plannedEndDate
    const main = legacyFlat ? projectAllocations : (mainStart && mainEnd ? [{ id: `project-${project.id}`, projectId: project.id, resourceType: 'PROJECT', resourceId: project.id, startDate: mainStart, endDate: mainEnd, status: 'CONFIRMED', periodMode: null, memberIds: [], displayName: project.identification, isProjectBar: true }] : [])
    return {
      id: project.id, kind: 'project', project, label: project.identification || 'Projeto sem identificação',
      secondary: (project.localities || []).join(' · '),
      tooltip: (project.localities || []).join(' · '),
      allocations: main,
      children: legacyFlat ? [] : projectAllocations.map((allocation) => ({ id: `allocation-${allocation.id}`, kind: 'child', project, label: allocation.displayName || (allocation.resourceType === 'TEAM' ? 'Equipe não identificada' : 'Funcionário não identificado'), secondary: allocation.periodMode === 'INHERITED' ? 'Período herdado' : 'Período personalizado', tooltip: allocation.periodMode === 'INHERITED' ? 'Período herdado do projeto' : 'Período personalizado da participação', allocations: [allocation], transports: [], unavailability: [] })),
      canExpand: projectAllocations.length > 0 || (project.allocationIds || []).length > 0,
      hasConflict: conflictProjects.has(project.id),
      hasNoResources: (project.allocationIds || []).length === 0 && projectAllocations.length === 0,
      transports: (data.transports || []).filter((transport) => transport.originProjectId === project.id), unavailability: [],
    }
  })
}

function pushGrouped(map, key, value) { if (key == null) return; const values = map.get(key) || []; values.push(value); map.set(key, values) }
function pushGroupedUnique(map, key, value) { if (key == null) return; const values = map.get(key) || []; if (!values.some((item) => item.id === value.id)) values.push(value); map.set(key, values) }

function matchesFilters(row, query, filters, issues) {
  const normalizedQuery = query.trim().toLocaleLowerCase('pt-BR')
  const allocations = [...(row.allocations || []), ...(row.children || []).flatMap((child) => child.allocations || [])]
  const allocationIds = new Set(allocations.map((allocation) => allocation.id))
  const searchable = [row.label, row.secondary, ...allocations.map((allocation) => allocation.displayName)].filter(Boolean).join(' ').toLocaleLowerCase('pt-BR')
  const relatedIssues = issues.filter((issue) => allocationIds.has(issue.id) || issue.projectId === row.project?.id || issue.relatedIds?.some((id) => allocationIds.has(id)))
  const hasConflict = Boolean(row.hasConflict) || allocations.some((allocation) => hasConflictForAllocation(allocation, issues))
  const hasPending = Boolean(row.hasNoResources) || relatedIssues.some((issue) => issue.severity === 'PENDING')
  if (normalizedQuery && !searchable.includes(normalizedQuery)) return false
  if (filters.conflicts && !hasConflict) return false
  if (filters.pending && !hasPending) return false
  if (filters.withoutResources && !row.hasNoResources) return false
  return true
}

function hasConflictForAllocation(allocation, issues) {
  return issues.some((issue) => issue.severity === 'ALERT' && (
    issue.id === allocation.id || issue.allocationId === allocation.id || issue.allocationIds?.includes(allocation.id) || issue.relatedAllocationIds?.includes(allocation.id) || issue.relatedIds?.includes(allocation.id) || (issue.projectId === allocation.projectId && issue.resourceId === allocation.resourceId)
  ))
}

function safeGeometry(startDate, endDate, from, to, dayWidth) {
  try { return dateToGeometry(startDate, endDate, { originDate: from, dayWidth, visibleStartDate: from, visibleEndDate: to }) } catch { return null }
}

function previewAllocation(allocation, row, interaction) {
  if (!interaction?.started || !interaction.deltaDays) return null
  const projectTarget = interaction.targets.find((target) => target.kind === 'project' && target.id === row.project?.id)
  const directTarget = interaction.targets.find((target) => target.kind === 'allocation' && target.id === allocation.id)
  if (!projectTarget && !directTarget) return null
  if (projectTarget) {
    if (interaction.mode === 'move') return { ...allocation, startDate: addDays(allocation.startDate, interaction.deltaDays), endDate: addDays(allocation.endDate, interaction.deltaDays) }
    if (allocation.isProjectBar || allocation.periodMode === 'INHERITED') return { ...allocation, ...resizeDates(allocation.startDate, allocation.endDate, interaction.deltaDays, interaction.resizeEdge) }
    return null
  }
  return { ...allocation, ...(interaction.mode === 'move' ? { startDate: addDays(allocation.startDate, interaction.deltaDays), endDate: addDays(allocation.endDate, interaction.deltaDays) } : resizeDates(allocation.startDate, allocation.endDate, interaction.deltaDays, interaction.resizeEdge)) }
}

function previewTransport(transport, interaction) {
  if (!interaction?.started || interaction.target?.kind !== 'transport' || interaction.target.id !== transport.id || transport.pending || !transport.arrivalDate) return null
  if (interaction.mode === 'move') return { ...transport, startDate: addDays(transport.startDate, interaction.deltaDays), arrivalDate: addDays(transport.arrivalDate, interaction.deltaDays) }
  const dates = resizeDates(transport.startDate, transport.arrivalDate, interaction.deltaDays, interaction.resizeEdge)
  return { ...transport, ...dates, durationDays: Math.max(1, differenceInDays(dates.endDate, dates.startDate)) }
}

function mutationCommands(interaction) {
  const commands = []
  const projectIds = new Set(interaction.targets.filter((target) => target.kind === 'project').map((target) => target.id))
  const seen = new Set()
  interaction.targets.forEach((target) => {
    if (target.kind === 'transport') {
      if (!target.transport?.startDate || !target.transport?.arrivalDate || target.transport.revision == null) return
      const dates = interaction.mode === 'move'
        ? { startDate: addDays(target.transport.startDate, interaction.deltaDays), endDate: addDays(target.transport.arrivalDate, interaction.deltaDays) }
        : resizeDates(target.transport.startDate, target.transport.arrivalDate, interaction.deltaDays, interaction.resizeEdge)
      const key = `transport:${target.id}`
      if (!seen.has(key)) { commands.push({ kind: 'transport', target: target.transport, startDate: dates.startDate, arrivalDate: dates.endDate, durationDays: interaction.mode === 'move' ? target.transport.durationDays : Math.max(1, differenceInDays(dates.endDate, dates.startDate)) }); seen.add(key) }
      return
    }
    if (target.kind === 'project') {
      if (!target.project?.plannedStartDate || !target.project?.plannedEndDate || target.project.revision == null) return
      const dates = interaction.mode === 'move'
        ? { startDate: addDays(target.project.plannedStartDate, interaction.deltaDays), endDate: addDays(target.project.plannedEndDate, interaction.deltaDays) }
        : resizeDates(target.project.plannedStartDate, target.project.plannedEndDate, interaction.deltaDays, interaction.resizeEdge)
      const key = `project:${target.id}`
      if (!seen.has(key)) { commands.push({ kind: 'project', target: target.project, mode: interaction.mode === 'move' ? 'MOVE' : 'RESIZE', ...dates }); seen.add(key) }
      return
    }
    if (projectIds.has(target.projectId) || target.allocation?.revision == null || seen.has(`allocation:${target.id}`)) return
    const dates = interaction.mode === 'move'
      ? { startDate: addDays(target.allocation.startDate, interaction.deltaDays), endDate: addDays(target.allocation.endDate, interaction.deltaDays) }
      : resizeDates(target.allocation.startDate, target.allocation.endDate, interaction.deltaDays, interaction.resizeEdge)
    commands.push({ kind: 'allocation', target: target.allocation, ...dates })
    seen.add(`allocation:${target.id}`)
  })
  return commands.filter((command) => compareDates(command.endDate || command.arrivalDate, command.startDate) >= 0)
}

function resizeDates(startDate, endDate, deltaDays, edge) {
  if (edge === 'resize-start') return { startDate: compareDates(addDays(startDate, deltaDays), endDate) > 0 ? endDate : addDays(startDate, deltaDays), endDate }
  return { startDate, endDate: compareDates(addDays(endDate, deltaDays), startDate) < 0 ? startDate : addDays(endDate, deltaDays) }
}

function hasConflict(allocation, issues) {
  if (allocation.isProjectBar) return issues.some((issue) => issue.severity === 'ALERT' && issue.projectId === allocation.projectId)
  return issues.some((issue) => issue.severity === 'ALERT' && (
    issue.id === allocation.id ||
    issue.allocationId === allocation.id ||
    issue.allocationIds?.includes(allocation.id) ||
    issue.relatedAllocationIds?.includes(allocation.id) ||
    issue.relatedIds?.includes(allocation.id) ||
    (issue.projectId === allocation.projectId && issue.resourceId === allocation.resourceId)
  ))
}

function TimelineContextMenu({ menu, navigationContext, onNavigateEntity, onClose, onEdit, onDeleteProject, onRemoveAllocation, onTransportEdit, onTransportCancel, onTransportLocate }) {
  const ref = useRef(null)
  const project = menu.item?.project || menu.item
  const allocation = menu.item?.allocation
  const transport = menu.item?.transport
  const isTransport = Boolean(transport)
  const isProject = !allocation && !isTransport
  useEffect(() => {
    ref.current?.querySelector('button')?.focus()
    const outside = (event) => { if (ref.current && !ref.current.contains(event.target)) onClose() }
    const escape = (event) => { if (event.key === 'Escape') { event.preventDefault(); onClose() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [onClose])
  const action = (handler) => (event) => { event.preventDefault(); handler?.() }
  const openEntity = (type, id) => { onClose(); onNavigateEntity?.(type, id, navigationContext) }
  const content = <div ref={ref} className="timeline-context-menu" role="menu" aria-label={isTransport ? `Ações do transporte ${transport.origin || 'origem'} para ${transport.destination || 'destino'}` : isProject ? `Ações de ${project.identification || 'projeto'}` : `Ações de ${allocation.displayName || 'participação'}`} style={{ left: menu.x, top: menu.y }}>
    {isTransport ? <>
      <button type="button" role="menuitem" onClick={action(() => onTransportEdit?.(transport))}><IconEdit size={16} />Editar transporte</button>
      <button type="button" role="menuitem" onClick={action(() => onTransportEdit?.(transport))}><IconCalendarEvent size={16} />Ajustar período</button>
      <button type="button" role="menuitem" onClick={action(() => onTransportLocate?.(transport, 'origin'))}><IconMapPin size={16} />Localizar origem</button>
      <button type="button" role="menuitem" onClick={action(() => onTransportLocate?.(transport, 'destination'))}><IconMapPin size={16} />Localizar destino</button>
      <button type="button" role="menuitem" className="is-danger" onClick={action(() => onTransportCancel?.(transport))}><IconTrash size={16} />Cancelar transporte</button>
    </> : isProject ? <>
      <button type="button" role="menuitem" onClick={action(() => onEdit?.({ projectId: project.id }))}><IconEdit size={16} />Editar projeto</button>
      <button type="button" role="menuitem" onClick={action(() => onEdit?.({ projectId: project.id }))}><IconUsers size={16} />Adicionar equipe</button>
      <button type="button" role="menuitem" onClick={action(() => onEdit?.({ projectId: project.id }))}><IconUserPlus size={16} />Adicionar funcionário</button>
      <button type="button" role="menuitem" onClick={() => openEntity('projects', project.id)}><IconExternalLink size={16} />Abrir em Projetos</button>
      <button type="button" role="menuitem" className="is-danger" onClick={action(() => onDeleteProject?.(project))}><IconTrash size={16} />Excluir projeto</button>
    </> : <>
      <button type="button" role="menuitem" onClick={action(() => onEdit?.(allocation))}><IconEdit size={16} />Editar participação</button>
      <button type="button" role="menuitem" onClick={action(() => onEdit?.(allocation))}><IconCalendarEvent size={16} />Alterar período</button>
      <button type="button" role="menuitem" onClick={() => openEntity(allocation.resourceType === 'TEAM' ? 'teams' : 'employees', allocation.resourceId)}><IconExternalLink size={16} />Abrir em {allocation.resourceType === 'TEAM' ? 'Equipes' : 'Funcionários'}</button>
      <button type="button" role="menuitem" className="is-danger" onClick={action(() => onRemoveAllocation?.(allocation))}><IconTrash size={16} />Remover participação</button>
    </>}
  </div>
  return createPortal(content, document.body)
}

function projectColor(id) {
  const text = String(id || '')
  let hash = 0
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

function TimelineColumnResizer({ value, onChange }) {
  const dragging = useRef(false)
  useEffect(() => {
    if (!dragging.current) return undefined
    const move = (event) => onChange(clamp(event.clientX - (document.querySelector('.timeline-scroll')?.getBoundingClientRect().left || 0), MIN_RESOURCE_WIDTH, MAX_RESOURCE_WIDTH))
    const stop = () => { dragging.current = false; document.body.classList.remove('is-resizing-timeline') }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', stop, { once: true })
    return () => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', stop) }
  })
  return <button className="timeline-column-resizer" type="button" role="separator" aria-orientation="vertical" aria-label="Largura da coluna de projetos" aria-valuemin={MIN_RESOURCE_WIDTH} aria-valuemax={MAX_RESOURCE_WIDTH} aria-valuenow={value} onPointerDown={() => { dragging.current = true; document.body.classList.add('is-resizing-timeline') }} onKeyDown={(event) => { if (event.key === 'ArrowLeft') onChange(clamp(value - 8, MIN_RESOURCE_WIDTH, MAX_RESOURCE_WIDTH)); if (event.key === 'ArrowRight') onChange(clamp(value + 8, MIN_RESOURCE_WIDTH, MAX_RESOURCE_WIDTH)) }} />
}

function chooseInitialDate(data, today) {
  const allocations = data.allocations || []
  const current = allocations.find((item) => item.startDate <= today && item.endDate >= today)
  if (current) return today
  const future = allocations.filter((item) => item.startDate > today).sort((left, right) => left.startDate.localeCompare(right.startDate))[0]
  return future?.startDate || today
}
function nearestCommitmentDate(data, today) {
  const allocations = data.allocations || []
  const future = allocations.filter((item) => item.startDate > today).sort((left, right) => left.startDate.localeCompare(right.startDate))[0]
  return future?.startDate || allocations.find((item) => item.startDate <= today && item.endDate >= today)?.startDate || allocations.map((item) => item.startDate).sort().at(-1) || null
}
function clampDate(value, from, to) { return compareDates(value, from) < 0 ? from : compareDates(value, to) > 0 ? to : value }
function translateStatus(status) { return { CONFIRMED: 'Confirmado', PENDING: 'Pendente', BLOCKING: 'Bloqueado', CANCELLED: 'Cancelado' }[status] || status || 'Confirmado' }
function todayWithin(today, from, to) { return today >= from && today <= to }
function formatMonth(date) { return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)) }
function weekday(date) { return new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)).replace('.', '') }

