import { useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconChevronDown,
  IconCrosshair,
  IconEdit,
  IconExternalLink,
  IconMinus,
  IconPlus,
  IconRefresh,
  IconTrash,
  IconTruck,
  IconUserPlus,
  IconUsers,
} from '@tabler/icons-react'
import { Button, IconButton } from '../../../components/ui/Button'
import { Select } from '../../../components/ui/Form'
import { EmptyState, ErrorState, LoadingState } from '../../../components/ui/DataDisplay'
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
  isWeekend,
  startOfMonth,
  todayIso,
  transportGeometry,
  xToDate,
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
    density: context.density,
    dayWidth: String(context.dayWidth),
    resourceWidth: String(context.resourceWidth),
    scrollLeft: String(Math.round(context.scrollLeft || 0)),
    scrollTop: String(Math.round(context.scrollTop || 0)),
  })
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

export function TimelinePanel({ fetcher = fetchTimeline, refreshKey = 0, initialContext = null, onAllocationClick, onProjectDelete, onAllocationRemove }) {
  const [{ from, to }] = useState(() => initialContext?.from && initialContext?.to ? { from: initialContext.from, to: initialContext.to } : currentMonthRange())
  const [state, setState] = useState({ status: 'loading', data: null, error: '' })
  const [attempt, setAttempt] = useState(0)
  const [preferences, setPreferences] = useState(() => readPreferences(initialContext || {}))
  const [view, setView] = useState(() => initialContext?.view || 'projects')
  const [expandedProjects, setExpandedProjects] = useState(() => new Set(initialContext?.expanded || []))
  const [positionRequest, setPositionRequest] = useState(null)
  const scrollRef = useRef(null)
  const initialPositioned = useRef(Boolean(initialContext?.scrollLeft != null || initialContext?.scrollTop != null))

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setState((current) => ({ status: 'loading', data: current.data, error: '' }))
    fetcher({ from, to }, controller.signal)
      .then((data) => { if (current) setState({ status: 'ready', data, error: '' }) })
      .catch((error) => {
        if (current && error.name !== 'AbortError') setState((current) => ({ status: 'error', data: current.data, error: error.message }))
      })
    return () => { current = false; controller.abort() }
  }, [attempt, fetcher, from, refreshKey, to])

  useEffect(() => { window.localStorage.setItem(PREFERENCE_KEY, JSON.stringify(preferences)) }, [preferences])
  useEffect(() => {
    if (state.status !== 'ready' || !state.data || initialPositioned.current) return
    initialPositioned.current = true
    setPositionRequest({ date: chooseInitialDate(state.data, todayIso(TIMEZONE)), token: 'initial' })
  }, [state.data, state.status])

  useEffect(() => {
    if (state.status !== 'ready' || !state.data || !scrollRef.current || !initialContext) return
    if (initialContext.scrollLeft != null) scrollRef.current.scrollLeft = initialContext.scrollLeft
    if (initialContext.scrollTop != null) scrollRef.current.scrollTop = initialContext.scrollTop
  }, [initialContext, state.data, state.status])

  const setPreference = (key, value) => setPreferences((current) => ({ ...current, [key]: value }))
  const locate = (date) => setPositionRequest({ date, token: `${date}-${Date.now()}` })
  const commitmentDate = state.data ? nearestCommitmentDate(state.data, todayIso(TIMEZONE)) : null

  return <section className="timeline-panel" aria-labelledby="planning-timeline-title">
    <div className="timeline-panel-heading">
      <div>
        <h2 id="planning-timeline-title">{VIEWS[view]}</h2>
      </div>
    </div>
    <TimelineControls view={view} onViewChange={setView} preferences={preferences} onPreference={setPreference} onReset={() => setPreferences(defaultPreferences())} onToday={() => locate(todayIso(TIMEZONE))} onLocate={() => commitmentDate && locate(commitmentDate)} hasCommitment={Boolean(commitmentDate)} />
    {state.status === 'loading' && !state.data && <LoadingState label="Carregando timeline…" />}
    {state.status === 'error' && <ErrorState title="Não foi possível atualizar a timeline." description={state.error} onRetry={() => setAttempt((value) => value + 1)} />}
    {state.data && <TimelineView data={state.data} view={view} timezone={TIMEZONE} density={preferences.density} dayWidth={preferences.dayWidth} resourceWidth={preferences.resourceWidth} expandedProjects={expandedProjects} onExpandedProjectsChange={setExpandedProjects} scrollRef={scrollRef} positionRequest={positionRequest} onResourceWidthChange={(value) => setPreference('resourceWidth', value)} onAllocationClick={onAllocationClick} onProjectDelete={onProjectDelete} onAllocationRemove={onAllocationRemove} onNavigateEntity={navigateToEntity} />}
    {state.status === 'loading' && state.data && <p className="timeline-refreshing" role="status">Atualizando planejamento…</p>}
  </section>
}

export function TimelineControls({ view = 'projects', onViewChange, preferences, onPreference, onReset, onToday, onLocate, hasCommitment }) {
  return <div className="timeline-controls" aria-label="Controles da timeline">
    <div className="timeline-control-group timeline-temporal-controls">
      <Button variant="secondary" onClick={onToday}>Hoje</Button>
      <Button variant="auxiliary" disabled={!hasCommitment} onClick={onLocate} icon={IconCrosshair}>Localizar compromisso</Button>
    </div>
    <div className="timeline-control-group timeline-view-control"><div className="timeline-view-tabs" role="tablist" aria-label="Visão do planejamento">{Object.entries(VIEWS).map(([id, label]) => <button key={id} type="button" role="tab" aria-selected={view === id} className={view === id ? 'is-active' : ''} onClick={() => onViewChange?.(id)}>{label}</button>)}</div></div>
    <div className="timeline-control-group timeline-density-control"><label htmlFor="timeline-density-select">Densidade</label><span className="timeline-select-wrap"><Select id="timeline-density-select" className="timeline-density-select" aria-label="Densidade vertical" value={preferences.density} onChange={(event) => onPreference('density', event.target.value)}><option value="compact">Compacta</option><option value="balanced">Equilibrada</option><option value="spacious">Espaçosa</option></Select><IconChevronDown className="timeline-select-indicator" size={16} aria-hidden="true" /></span></div>
    <div className="timeline-control-group timeline-zoom-control"><span>Zoom</span><IconButton icon={IconMinus} label="Diminuir zoom" onClick={() => onPreference('dayWidth', clamp(preferences.dayWidth - 8, MIN_DAY_WIDTH, MAX_DAY_WIDTH))} disabled={preferences.dayWidth <= MIN_DAY_WIDTH} /><span className="timeline-zoom-value">{preferences.dayWidth}px</span><IconButton icon={IconPlus} label="Aumentar zoom" onClick={() => onPreference('dayWidth', clamp(preferences.dayWidth + 8, MIN_DAY_WIDTH, MAX_DAY_WIDTH))} disabled={preferences.dayWidth >= MAX_DAY_WIDTH} /></div>
    <div className="timeline-control-group timeline-restore-control"><Button variant="ghost" onClick={onReset} icon={IconRefresh}>Restaurar</Button></div>
  </div>
}

export function TimelineView({ data, view = 'projects', timezone = TIMEZONE, density = 'compact', dayWidth = DAY_WIDTH, resourceWidth = 224, expandedProjects: controlledExpandedProjects, onExpandedProjectsChange, scrollRef, positionRequest, onResourceWidthChange, onAllocationClick, onProjectDelete, onAllocationRemove, onNavigateEntity }) {
  const from = data?.from
  const to = data?.to
  const days = useMemo(() => (from && to ? dateRange(from, to) : []), [from, to])
  const periods = useMemo(() => (from && to ? generatePeriods({ from, to }) : []), [from, to])
  const today = todayIso(timezone)
  const allocations = data?.allocations || []
  const transports = data?.transports || []
  const issues = data?.issues || []
  const densityConfig = DENSITIES[density] || DENSITIES.compact
  const rowData = useMemo(() => buildRows(view, data), [data, view])
  const [localExpandedProjects, setLocalExpandedProjects] = useState(() => new Set())
  const expandedProjects = controlledExpandedProjects || localExpandedProjects
  const setExpandedProjects = onExpandedProjectsChange || setLocalExpandedProjects
  const [contextMenu, setContextMenu] = useState(null)
  const gridStyle = { '--timeline-day-count': days.length, '--timeline-day-width': `${dayWidth}px`, '--timeline-track-width': `${days.length * dayWidth}px`, '--timeline-resource-width': `${resourceWidth}px` }
  const lastPositionToken = useRef(null)
  const handleAllocationClick = (allocation) => onAllocationClick?.(allocation, data)
  const handleContextMenu = (item, target) => {
    if (!target) return
    const rect = target.getBoundingClientRect()
    setContextMenu({ item, x: Math.min(rect.left, window.innerWidth - 280), y: Math.min(rect.bottom + 6, window.innerHeight - 260), target })
  }
  useEffect(() => {
    setExpandedProjects((current) => {
      const ids = new Set(rowData.filter((row) => row.kind === 'project').map((row) => row.id))
      const next = new Set([...current].filter((id) => ids.has(id)))
      return next.size === current.size ? current : next
    })
  }, [rowData])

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
        <div className="timeline-body">
          {view === 'projects' && transports.length > 0 && <TransportRow transports={transports} from={from} to={to} today={today} dayWidth={dayWidth} />}
          {rowData.flatMap((row) => {
            const rows = [row]
            if (view === 'projects' && row.kind === 'project' && expandedProjects.has(row.id)) rows.push(...row.children)
            return rows
          }).map((row) => <TimelineRow key={`${view}-${row.id}`} row={row} issues={issues} from={from} to={to} today={today} density={densityConfig} dayWidth={dayWidth} view={view} expanded={row.kind === 'project' && expandedProjects.has(row.id)} onToggle={() => setExpandedProjects((current) => { const next = new Set(current); next.has(row.id) ? next.delete(row.id) : next.add(row.id); return next })} onAllocationClick={handleAllocationClick} onContextMenu={(onProjectDelete || onAllocationRemove) ? handleContextMenu : undefined} />)}
          {rowData.length === 0 && <EmptyTimelineRow label={{ projects: 'projeto', teams: 'equipe', employees: 'funcionário' }[view]} />}
          {rowData.length > 0 && <TimelineFillerRow />}
        </div>
      </div>
    </div>
    {contextMenu && <TimelineContextMenu menu={contextMenu} navigationContext={{ from, to, view, density, dayWidth, resourceWidth, expanded: [...expandedProjects], scrollLeft: scrollRef?.current?.scrollLeft || 0, scrollTop: scrollRef?.current?.scrollTop || 0 }} onNavigateEntity={onNavigateEntity} onClose={() => setContextMenu(null)} onEdit={(item) => { setContextMenu(null); onAllocationClick?.(item.allocation || item, data) }} onDeleteProject={(project) => { setContextMenu(null); onProjectDelete?.(project) }} onRemoveAllocation={(allocation) => { setContextMenu(null); onAllocationRemove?.(allocation) }} />}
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

function TimelineRow({ row, issues, from, to, today, density, dayWidth, view, expanded, onToggle, onAllocationClick, onContextMenu }) {
  const positioned = layoutAllocations(row.allocations, from, to, dayWidth)
  const rowHeight = Math.max(density.rowHeight, positioned.lanes * density.barHeight + density.padding * 2)
  const projectBarVisible = positioned.items.some(({ allocation }) => allocation.isProjectBar)
  const showColumnConflict = row.kind === 'project' && row.hasConflict && !projectBarVisible
  return <div className="timeline-row" style={{ '--timeline-row-height': `${rowHeight}px` }}>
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
      {row.transports?.map((transport) => <TransportMarker key={transport.id} transport={transport} from={from} to={to} dayWidth={dayWidth} />)}
      {positioned.items.map(({ allocation, geometry, lane }) => <AllocationBar key={`${view}-${allocation.id}`} allocation={allocation} geometry={geometry} lane={lane} conflict={hasConflict(allocation, issues)} pending={row.kind === 'project' && row.hasNoResources} density={density} displayName={allocation.displayName} onClick={(item, target) => { if (item.isProjectBar && onContextMenu) onContextMenu(row.project, target); else if (onContextMenu) onContextMenu({ allocation: item, project: row.project }, target); else onAllocationClick?.(item.isProjectBar ? (row.children?.[0]?.allocations?.[0] || item) : item) }} />)}
    </div>
  </div>
}

function EmptyTimelineRow({ label }) {
  return <div className="timeline-empty-row"><div className="timeline-resource-cell"><strong>Nenhum {label.toLowerCase()} no período</strong><span>Use Criar para iniciar um compromisso.</span></div><div className="timeline-track"><span className="timeline-empty-track-label">Calendário disponível para novos compromissos</span></div></div>
}

function TimelineFillerRow() {
  return <div className="timeline-filler-row" aria-hidden="true"><div className="timeline-resource-cell" /><div className="timeline-track" /></div>
}

function TransportRow({ transports, from, to, today, dayWidth }) {
  return <div className="timeline-row timeline-transport-row">
    <div className="timeline-resource-cell"><strong><IconTruck size={16} aria-hidden="true" /> Transportes</strong><span>Confirmados e pendências</span></div>
    <div className="timeline-track" aria-label="Transportes do período">
      {todayWithin(today, from, to) && <div className="timeline-today-line" style={{ left: dateToX(today, { originDate: from, dayWidth }) }} aria-hidden="true" />}
      {transports.map((transport) => <TransportMarker key={transport.id} transport={transport} from={from} to={to} dayWidth={dayWidth} />)}
    </div>
  </div>
}

function AllocationBar({ allocation, geometry, lane, conflict, pending, density, displayName, onClick }) {
  const [surface, rail] = projectColor(allocation.projectId)
  const label = `${displayName || 'Compromisso'} · ${allocation.startDate} a ${allocation.endDate} · ${inclusiveDuration(allocation.startDate, allocation.endDate)} dias · ${translateStatus(allocation.status)}`
  return <button type="button" className={`timeline-allocation ${allocation.isProjectBar ? 'is-project-bar' : ''} ${pending ? 'is-pending' : ''} ${conflict ? 'is-conflict' : ''}`} onClick={(event) => onClick?.(allocation, event.currentTarget)} title={label} aria-label={label} data-allocation-id={allocation.id} style={{ left: geometry.x, width: geometry.width, top: density.padding + lane * density.barHeight, '--allocation-surface': surface, '--allocation-rail': rail, '--timeline-bar-height': `${density.barHeight}px` }}>
    <span className="timeline-allocation-rail" aria-hidden="true" />
    <span className="timeline-allocation-content">{conflict && <IconAlertTriangle size={13} aria-label="Conflito" />}<span>{displayName || translateStatus(allocation.status)}</span></span>
  </button>
}

function UnavailableBar({ item, from, to, dayWidth }) {
  const geometry = safeGeometry(item.startDate, item.endDate, from, to, dayWidth)
  if (!geometry) return null
  return <span className="timeline-unavailability" style={{ left: geometry.x, width: geometry.width }} title={`Indisponibilidade: ${item.startDate} a ${item.endDate}`} aria-label={`Indisponibilidade: ${item.startDate} a ${item.endDate}`} />
}

function TransportMarker({ transport, from, to, dayWidth }) {
  const pending = transport.pending === true || transport.durationDays == null || transport.arrivalDate == null
  const label = pending ? `Transporte pendente: ${transport.origin || 'origem não informada'} para ${transport.destination || 'destino não informado'}` : `Transporte: ${transport.origin} para ${transport.destination}, ${transport.durationDays} dias`
  if (!transport.startDate) return <span className="timeline-pending-transport timeline-pending-outside" title={label} aria-label={label}><IconTruck size={15} /> Pendente</span>
  const normalized = transportGeometry(transport, { originDate: from, dayWidth, visibleStartDate: from, visibleEndDate: to }, dateToGeometry)
  if (normalized.pending) {
    return <span className="timeline-pending-transport" style={{ left: dateToX(transport.startDate, { originDate: from, dayWidth }) }} title={label} aria-label={label} tabIndex="0"><IconTruck size={15} /></span>
  }
  if (!normalized.geometry) return null
  return <span className="timeline-transport" style={{ left: normalized.geometry.x, width: normalized.geometry.width }} title={label} aria-label={label} tabIndex="0"><IconTruck size={14} /> <span>{transport.durationDays}d</span></span>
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
      hasNoResources: (project.allocationIds || []).length === 0 && projectAllocations.length === 0, transports: [], unavailability: [],
    }
  })
}

function pushGrouped(map, key, value) { if (key == null) return; const values = map.get(key) || []; values.push(value); map.set(key, values) }
function pushGroupedUnique(map, key, value) { if (key == null) return; const values = map.get(key) || []; if (!values.some((item) => item.id === value.id)) values.push(value); map.set(key, values) }

function safeGeometry(startDate, endDate, from, to, dayWidth) {
  try { return dateToGeometry(startDate, endDate, { originDate: from, dayWidth, visibleStartDate: from, visibleEndDate: to }) } catch { return null }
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

function TimelineContextMenu({ menu, navigationContext, onNavigateEntity, onClose, onEdit, onDeleteProject, onRemoveAllocation }) {
  const ref = useRef(null)
  const project = menu.item?.project || menu.item
  const allocation = menu.item?.allocation
  const isProject = !allocation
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
  const content = <div ref={ref} className="timeline-context-menu" role="menu" aria-label={isProject ? `Ações de ${project.identification || 'projeto'}` : `Ações de ${allocation.displayName || 'participação'}`} style={{ left: menu.x, top: menu.y }}>
    {isProject ? <>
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

