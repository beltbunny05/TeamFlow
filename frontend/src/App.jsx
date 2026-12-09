import { useEffect, useState } from 'react'
import {
  IconCalendarEvent,
  IconChevronLeft,
  IconChevronRight,
  IconFolder,
  IconSettings,
  IconUser,
  IconUsersGroup,
} from '@tabler/icons-react'
import { TeamPage } from './features/teams/TeamPage'
import { ProjectPage } from './features/projects/ProjectPage'
import { EmployeePage } from './features/employees/EmployeePage'
import { PlanningPage } from './features/planning/PlanningPage'

const NAVIGATION = [
  { id: 'planning', label: 'Planejamento', Icon: IconCalendarEvent },
  { id: 'projects', label: 'Projetos', Icon: IconFolder },
  { id: 'teams', label: 'Equipes', Icon: IconUsersGroup },
  { id: 'employees', label: 'Funcionários', Icon: IconUser },
  { id: 'settings', label: 'Configurações', Icon: IconSettings, disabled: true },
]
const SIDEBAR_PREFERENCE = 'teamflow.sidebar.mode'
const SECTIONS = new Set(NAVIGATION.filter((item) => !item.disabled).map((item) => item.id))

function sectionFromLocation() {
  const value = window.location.hash.replace(/^#\/?/, '')
  return SECTIONS.has(value) ? value : 'teams'
}

function App() {
  const [section, setSection] = useState(sectionFromLocation)
  const [sidebarCompact, setSidebarCompact] = useState(() => window.localStorage.getItem(SIDEBAR_PREFERENCE) === 'compact')

  const navigate = (nextSection) => {
    if (!SECTIONS.has(nextSection)) return
    setSection(nextSection)
    window.history.replaceState(null, '', `#${nextSection}`)
  }

  useEffect(() => {
    const onHashChange = () => setSection(sectionFromLocation())
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_PREFERENCE, sidebarCompact ? 'compact' : 'expanded')
  }, [sidebarCompact])

  const activeLabel = NAVIGATION.find((item) => item.id === section)?.label || 'Planejamento'

  return (
    <div className={sidebarCompact ? 'app-frame is-sidebar-compact' : 'app-frame'}>
      <Sidebar compact={sidebarCompact} section={section} onNavigate={navigate} onToggle={() => setSidebarCompact((value) => !value)} />
      <main className="app-main">
        <header className="workspace-header">
          <div>
            <p className="workspace-kicker">WORKSPACE OPERACIONAL</p>
            <h1 className="workspace-title">{activeLabel}</h1>
          </div>
          <div className="workspace-tools" aria-label="Contexto do workspace">
            <span className="workspace-context-label">Organização</span>
            <strong>Contexto local</strong>
          </div>
        </header>
        <div className="page-content">
          {section === 'teams' ? <TeamPage /> : section === 'projects' ? <ProjectPage /> : section === 'employees' ? <EmployeePage /> : <PlanningPage />}
        </div>
      </main>
    </div>
  )
}

function Sidebar({ compact, section, onNavigate, onToggle }) {
  return (
    <aside className={compact ? 'sidebar is-compact' : 'sidebar'} aria-label="Navegação principal" data-sidebar-mode={compact ? 'compact' : 'expanded'}>
      <div className="sidebar-brand"><span className="brand-mark" aria-hidden="true">TF</span><span className="brand-name">TeamFlow</span></div>
      <div className="sidebar-section">
        <p className="sidebar-label">Módulos</p>
        {NAVIGATION.map(({ id, label, Icon, disabled }) => <button key={id} className={section === id ? 'sidebar-link active' : 'sidebar-link'} type="button" disabled={disabled} aria-current={section === id ? 'page' : undefined} title={compact ? (disabled ? `${label} · Em breve` : label) : undefined} onClick={() => onNavigate(id)}><Icon size={20} stroke={1.5} aria-hidden="true" /><span className="sidebar-link-label">{label}</span>{disabled && <span className="sidebar-pending">Em breve</span>}</button>)}
      </div>
      <div className="sidebar-footer">
        <button className="sidebar-toggle" type="button" aria-label={compact ? 'Expandir navegação' : 'Compactar navegação'} aria-pressed={compact} title={compact ? 'Expandir navegação' : 'Compactar navegação'} onClick={onToggle}>
          {compact ? <IconChevronRight size={20} stroke={1.5} aria-hidden="true" /> : <IconChevronLeft size={20} stroke={1.5} aria-hidden="true" />}
          <span className="sidebar-link-label">{compact ? 'Expandir' : 'Compactar'}</span>
        </button>
      </div>
    </aside>
  )
}

export default App
