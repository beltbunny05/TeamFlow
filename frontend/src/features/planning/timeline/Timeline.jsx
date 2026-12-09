import { useEffect, useMemo, useState } from 'react'
import {
  IconAlertTriangle,
  IconCalendarEvent,
  IconLock,
  IconTruck,
} from '@tabler/icons-react'
import { EmptyState, ErrorState, LoadingState } from '../../../components/ui/DataDisplay'
import { PLANNING_API_URL } from '../../../app/config'
import { request } from '../../../services/httpClient'
import {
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
} from './index'
import './timeline.css'

const TIMEZONE = 'America/Sao_Paulo'
const DAY_WIDTH = 72
const DENSITIES = {
  compact: { rowHeight: 30, barHeight: 30, padding: 0 },
  balanced: { rowHeight: 44, barHeight: 28, padding: 8 },
  spacious: { rowHeight: 60, barHeight: 36, padding: 12 },
}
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

async function fetchTimeline({ from, to }, signal) {
  const query = new URLSearchParams({ from, to })
  return request(PLANNING_API_URL, `/planning/timeline?${query.toString()}`, { signal })
}

export function TimelinePanel({ fetcher = fetchTimeline }) {
  const [{ from, to }] = useState(currentMonthRange)
  const [state, setState] = useState({ status: 'loading', data: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    let current = true
    setState({ status: 'loading', data: null, error: '' })
    fetcher({ from, to }, controller.signal)
      .then((data) => { if (current) setState({ status: 'ready', data, error: '' }) })
      .catch((error) => {
        if (current && error.name !== 'AbortError') setState({ status: 'error', data: null, error: error.message })
      })
    return () => { current = false; controller.abort() }
  }, [attempt, fetcher, from, to])

  return <section className="timeline-panel" aria-labelledby="planning-timeline-title">
    <div className="timeline-panel-heading">
      <div>
        <p className="eyebrow">VISÃO TEMPORAL</p>
        <h2 id="planning-timeline-title">Projetos</h2>
        <p className="timeline-panel-description">Planejamento confirmado por dias de calendário. Fins de semana permanecem operacionais.</p>
      </div>
      <span className="timeline-source"><IconCalendarEvent size={16} aria-hidden="true" /> Confirmado</span>
    </div>
    {state.status === 'loading' && <LoadingState label="Carregando timeline…" />}
    {state.status === 'error' && <ErrorState title="Não foi possível carregar a timeline." description={state.error} onRetry={() => setAttempt((value) => value + 1)} />}
    {state.status === 'ready' && <TimelineView data={state.data} timezone={TIMEZONE} />}
  </section>
}

export function TimelineView({ data, timezone = TIMEZONE, density = 'compact' }) {
  const from = data?.from
  const to = data?.to
  const days = useMemo(() => (from && to ? dateRange(from, to) : []), [from, to])
  const periods = useMemo(() => (from && to ? generatePeriods({ from, to }) : []), [from, to])
  const today = todayIso(timezone)
  const projects = data?.projects || []
  const allocations = data?.allocations || []
  const transports = data?.transports || []
  const issues = data?.issues || []
  const densityConfig = DENSITIES[density] || DENSITIES.compact
  const gridStyle = { '--timeline-day-count': days.length, '--timeline-track-width': `${days.length * DAY_WIDTH}px` }

  if (!from || !to) return <EmptyState title="Timeline sem período" description="O planejamento retornado não contém um intervalo temporal válido." />
  if (projects.length === 0 && transports.length === 0) return <EmptyState title="Nenhum compromisso no período" description="Não há projetos ou transportes confirmados no intervalo consultado." />

  return <div className="timeline-frame" data-source={data.source || 'CONFIRMED'} data-density={density}>
    <div className="timeline-scroll" role="region" aria-label="Timeline de projetos" tabIndex="0">
      <div className="timeline-canvas" style={gridStyle}>
        <TimelineHeader days={days} periods={periods} today={today} />
        <div className="timeline-body">
          {transports.length > 0 && <TransportRow transports={transports} from={from} to={to} today={today} />}
          {projects.map((project) => <ProjectRow key={project.id} project={project} allocations={allocations} issues={issues} from={from} to={to} today={today} density={densityConfig} />)}
        </div>
      </div>
    </div>
    <p className="timeline-caption"><span className="timeline-caption-icon" aria-hidden="true" /> {days.length} dias · {data.source === 'PROPOSAL' ? 'proposta explicitamente consultada' : 'planejamento confirmado'} · timezone de referência: {timezone}</p>
  </div>
}

function TimelineHeader({ days, periods, today }) {
  return <div className="timeline-calendar-header">
    <div className="timeline-resource-header">Projetos</div>
    <div className="timeline-header-track">
      <div className="timeline-months" aria-hidden="true">{periods.map((period) => <div key={period.startDate} className="timeline-month" style={{ gridColumn: `span ${inclusiveDuration(period.startDate, period.endDate)}` }}>{formatMonth(period.startDate)}</div>)}</div>
      <div className="timeline-days" aria-label="Dias do calendário">{days.map((day) => <div key={day} className={`timeline-day ${isWeekend(day) ? 'is-weekend' : ''} ${day === today ? 'is-today' : ''}`}><span>{day.slice(8)}</span><small>{weekday(day)}</small></div>)}</div>
    </div>
  </div>
}

function ProjectRow({ project, allocations, issues, from, to, today, density }) {
  const projectAllocations = allocations.filter((allocation) => allocation.projectId === project.id)
  const positioned = layoutAllocations(projectAllocations, from, to)
  const rowHeight = Math.max(density.rowHeight, positioned.lanes * density.barHeight + density.padding * 2)
  const [surface, rail] = projectColor(project.id)
  return <div className="timeline-row" style={{ '--timeline-row-height': `${rowHeight}px` }}>
    <div className="timeline-resource-cell">
      <strong>{project.identification || 'Projeto sem identificação'}</strong>
      {project.localities?.length > 0 && <span>{project.localities.join(' · ')}</span>}
      {projectAllocations.length === 0 && <span className="timeline-muted">Sem alocação confirmada no período</span>}
    </div>
    <div className="timeline-track" aria-label={`Projeto ${project.identification || project.id}`}>
      {todayWithin(today, from, to) && <div className="timeline-today-line" style={{ left: dateToX(today, { originDate: from, dayWidth: DAY_WIDTH }) }} aria-hidden="true" />}
      {positioned.items.map(({ allocation, geometry, lane }) => <AllocationBar key={allocation.id} allocation={allocation} geometry={geometry} lane={lane} surface={surface} rail={rail} conflict={hasConflict(allocation, issues)} density={density} />)}
    </div>
  </div>
}

function TransportRow({ transports, from, to, today }) {
  return <div className="timeline-row timeline-transport-row">
    <div className="timeline-resource-cell"><strong><IconTruck size={16} aria-hidden="true" /> Transportes</strong><span>Confirmados e pendências</span></div>
    <div className="timeline-track" aria-label="Transportes do período">
      {todayWithin(today, from, to) && <div className="timeline-today-line" style={{ left: dateToX(today, { originDate: from, dayWidth: DAY_WIDTH }) }} aria-hidden="true" />}
      {transports.map((transport) => <TransportMarker key={transport.id} transport={transport} from={from} to={to} />)}
    </div>
  </div>
}

function AllocationBar({ allocation, geometry, lane, surface, rail, conflict, density }) {
  const label = `${allocation.projectId || 'Projeto'} · ${allocation.startDate} a ${allocation.endDate} · ${inclusiveDuration(allocation.startDate, allocation.endDate)} dias${allocation.fixed ? ' · compromisso fixado' : ''}`
  return <span className={`timeline-allocation ${conflict ? 'is-conflict' : ''}`} tabIndex="0" title={label} aria-label={label} style={{ left: geometry.x, width: geometry.width, top: density.padding + lane * density.barHeight, '--allocation-surface': surface, '--allocation-rail': rail, '--timeline-bar-height': `${density.barHeight}px` }}>
    <span className="timeline-allocation-rail" aria-hidden="true" />
    <span className="timeline-allocation-content">{allocation.fixed && <IconLock size={13} aria-label="Fixado" />}{conflict && <IconAlertTriangle size={13} aria-label="Conflito" />}<span>{allocation.status || 'Confirmado'}</span></span>
  </span>
}

function TransportMarker({ transport, from, to }) {
  const pending = transport.pending === true || transport.durationDays == null || transport.arrivalDate == null
  const label = pending ? `Transporte pendente: ${transport.origin || 'origem não informada'} para ${transport.destination || 'destino não informado'}` : `Transporte: ${transport.origin} para ${transport.destination}, ${transport.durationDays} dias`
  if (!transport.startDate) return <span className="timeline-pending-transport timeline-pending-outside" title={label} aria-label={label}><IconTruck size={15} /> Pendente</span>
  const normalized = transportGeometry(transport, { originDate: from, dayWidth: DAY_WIDTH, visibleStartDate: from, visibleEndDate: to }, dateToGeometry)
  if (normalized.pending) {
    return <span className="timeline-pending-transport" style={{ left: dateToX(transport.startDate, { originDate: from, dayWidth: DAY_WIDTH }) }} title={label} aria-label={label} tabIndex="0"><IconTruck size={15} /></span>
  }
  if (!normalized.geometry) return null
  return <span className="timeline-transport" style={{ left: normalized.geometry.x, width: normalized.geometry.width }} title={label} aria-label={label} tabIndex="0"><IconTruck size={14} /> <span>{transport.durationDays}d</span></span>
}

function layoutAllocations(allocations, from, to) {
  const items = allocations.map((allocation) => ({ allocation, geometry: safeGeometry(allocation.startDate, allocation.endDate, from, to) })).filter((item) => item.geometry).sort((left, right) => left.geometry.x - right.geometry.x || left.geometry.width - right.geometry.width || String(left.allocation.id).localeCompare(String(right.allocation.id)))
  const laneEnds = []
  items.forEach((item) => {
    let lane = laneEnds.findIndex((end) => end <= item.geometry.x)
    if (lane < 0) lane = laneEnds.length
    laneEnds[lane] = item.geometry.x + item.geometry.width
    item.lane = lane
  })
  return { items, lanes: laneEnds.length }
}

function safeGeometry(startDate, endDate, from, to) {
  try { return dateToGeometry(startDate, endDate, { originDate: from, dayWidth: DAY_WIDTH, visibleStartDate: from, visibleEndDate: to }) } catch { return null }
}

function hasConflict(allocation, issues) {
  return issues.some((issue) => issue.severity === 'ALERT' && (issue.id === allocation.id || issue.relatedIds?.includes(allocation.id)))
}

function projectColor(id) {
  const text = String(id || '')
  let hash = 0
  for (let index = 0; index < text.length; index += 1) hash = ((hash << 5) - hash + text.charCodeAt(index)) | 0
  return PALETTE[Math.abs(hash) % PALETTE.length]
}

function todayWithin(today, from, to) { return today >= from && today <= to }
function formatMonth(date) { return new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)) }
function weekday(date) { return new Intl.DateTimeFormat('pt-BR', { weekday: 'short', timeZone: 'UTC' }).format(new Date(`${date}T00:00:00Z`)).replace('.', '') }

