import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PlanningPage } from './PlanningPage'
import { projectEditMode } from '../projects/UnifiedProjectForm'

const team = { id: 'team-1', identification: 'Equipe Norte' }
const employee = { id: 'employee-1', identification: 'Ana Silva' }
const timeline = { organizationId: 'org-1', from: '2026-12-01', to: '2026-12-31', source: 'CONFIRMED', projects: [], teams: [], employees: [], allocations: [], transports: [], issues: [] }

function responseFor(url, options = {}) {
  if (url.includes('/planning/timeline')) return timeline
  if (url.includes('/teams')) return { content: [team], totalPages: 1 }
  if (url.includes('/employees')) return { content: [employee], totalPages: 1 }
  if (url.includes('/planning/projects') && options.method === 'POST') return { __httpStatus: 200, persistenceStatus: 'SAVED', project: { id: 'project-new' } }
  return { content: [], totalPages: 1 }
}

describe('fluxo operacional direto da PlanningPage', () => {
  beforeEach(() => { globalThis.fetch = vi.fn().mockImplementation(async (url, options) => ({ ok: true, status: 200, headers: new Headers(), json: async () => responseFor(url, options) })) })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('oferece Novo projeto e não expõe propostas ou Nova alocação', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }))
    expect(screen.getByRole('menuitem', { name: 'Novo projeto' })).toBeInTheDocument()
    expect(screen.queryByRole('menuitem', { name: 'Nova alocação' })).not.toBeInTheDocument()
    expect(screen.queryByText(/proposta/i)).not.toBeInTheDocument()
  })

  it('abre o formulário com equipes e funcionários reais e permite projeto sem recursos', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Novo projeto' }))
    await waitFor(() => expect(screen.getByText('Equipe Norte')).toBeInTheDocument())
    expect(screen.getByText('Ana Silva')).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: 'Novo projeto' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Salvar' })).toBeInTheDocument()
    expect(screen.queryByText(/intenção operacional/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Fechar' })).toBeInTheDocument()
  })

  it('pesquisa recursos, mostra seleção abaixo do seletor e permite remoção', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Novo projeto' }))
    await waitFor(() => expect(screen.getByText('Equipe Norte')).toBeInTheDocument())
    fireEvent.change(screen.getByRole('searchbox', { name: 'Pesquisar equipes' }), { target: { value: 'Norte' } })
    fireEvent.click(screen.getByRole('option', { name: 'Equipe Norte' }))
    expect(screen.getByText('Selecionados')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Remover Equipe Norte' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Remover Equipe Norte' }))
    expect(screen.queryByRole('button', { name: 'Remover Equipe Norte' })).not.toBeInTheDocument()
  })

  it('envia uma única intenção coordenada com participações e sem fixed', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Novo projeto' }))
    await waitFor(() => expect(screen.getByText('Equipe Norte')).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText(/Nome/), { target: { value: 'Projeto Direto' } })
    fireEvent.change(screen.getByLabelText(/Data inicial/), { target: { value: '2026-12-03' } })
    fireEvent.change(screen.getByLabelText(/Data final/), { target: { value: '2026-12-05' } })
    fireEvent.click(screen.getByRole('option', { name: 'Equipe Norte' }))
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.getByText('Projeto salvo.')).toBeInTheDocument())
    const post = globalThis.fetch.mock.calls.find(([url, options]) => url.includes('/planning/projects') && options.method === 'POST')
    const body = JSON.parse(post[1].body)
    expect(body.identification).toBe('Projeto Direto')
    expect(body.participations).toEqual([expect.objectContaining({ resourceId: team.id, periodMode: 'INHERITED' })])
    expect(post[1].headers['Idempotency-Key']).toMatch(/^create-project-/)
    expect(body.fixed).toBeUndefined()
  })

  it('permite salvar somente o nome e envia período automático de cinco dias', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar' })).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: 'Criar' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Novo projeto' }))
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'Novo projeto' })).toBeInTheDocument())
    fireEvent.change(screen.getByLabelText(/Nome/), { target: { value: 'Somente nome' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))
    await waitFor(() => expect(screen.getByText('Projeto salvo.')).toBeInTheDocument())
    const post = globalThis.fetch.mock.calls.find(([url, options]) => url.includes('/planning/projects') && options.method === 'POST')
    const body = JSON.parse(post[1].body)
    expect(body.plannedStartDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect(body.plannedEndDate).toMatch(/^\d{4}-\d{2}-\d{2}$/)
    expect((Date.parse(`${body.plannedEndDate}T00:00:00Z`) - Date.parse(`${body.plannedStartDate}T00:00:00Z`)) / 86400000).toBe(4)
    expect(body.localities).toEqual([])
    expect(body.participations).toEqual([])
  })

  it('usa RESIZE ao editar o período do projeto para atualizar participações herdadas', () => {
    expect(projectEditMode({ plannedStartDate: '2026-12-03', plannedEndDate: '2026-12-05' }, { plannedStartDate: '2026-12-04', plannedEndDate: '2026-12-05' })).toBe('RESIZE')
    expect(projectEditMode({ plannedStartDate: '2026-12-03', plannedEndDate: '2026-12-05' }, { plannedStartDate: '2026-12-03', plannedEndDate: '2026-12-05' })).toBe('UPDATE')
  })

  it('fecha o menu por clique externo e Escape', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByRole('button', { name: 'Criar' })).toBeInTheDocument())
    const create = screen.getByRole('button', { name: 'Criar' })
    fireEvent.click(create)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    fireEvent.click(create)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })
})
