import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { PlanningPage } from './PlanningPage'

const project = { id: 'project-1', identification: 'Projeto Alpha', client: null, plannedStartDate: '2026-12-03', plannedEndDate: '2026-12-05', localities: [{ identification: 'Franca' }] }
const team = { id: 'team-1', identification: 'Equipe Norte', totalMembers: 3, status: 'ATIVA', competencies: [], qualifications: [], composition: [] }
const employee = { id: 'employee-1', identification: 'Ana Silva', primaryRole: 'Técnica', initialLocation: 'Franca', active: true }

function responseFor(url, options = {}) {
  if (url.includes('/planning/timeline')) return { organizationId: 'org-1', from: '2026-12-01', to: '2026-12-31', source: 'CONFIRMED', proposal: null, projects: [{ id: project.id, identification: project.identification, localities: ['Franca'], allocationIds: ['allocation-1'], proposalAllocationIds: [] }], teams: [{ id: team.id, identification: team.identification, employeeIds: [], allocationIds: ['allocation-1'], proposalAllocationIds: [] }], employees: [], allocations: [{ id: 'allocation-1', projectId: project.id, resourceType: 'TEAM', resourceId: team.id, startDate: '2026-12-03', endDate: '2026-12-03', fixed: false, status: 'CONFIRMED', memberIds: [], source: 'CONFIRMED', operation: 'RETAIN' }], proposalAllocations: [], transports: [], proposalTransports: [], issues: [] }
  if (url.includes('/projects')) return { content: [project], page: 0, size: 100, totalElements: 1, totalPages: 1 }
  if (url.includes('/teams')) return { content: [team], page: 0, size: 100, totalElements: 1, totalPages: 1 }
  if (url.includes('/employees')) return { content: [employee], page: 0, size: 100, totalElements: 1, totalPages: 1 }
  if (url.includes('/planning/allocations') && options.method === 'POST') return { id: 'allocation-new' }
  if (url.includes('/planning/allocations')) return []
  if (url.includes('/planning/transports')) return []
  if (url.includes('/planning/proposals')) return []
  return { content: [] }
}

describe('fluxo operacional da PlanningPage', () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn().mockImplementation(async (url, options) => ({ ok: true, json: async () => responseFor(url, options) }))
  })
  afterEach(() => { cleanup(); vi.restoreAllMocks() })

  it('abre o menu Criar e carrega seletores com projetos, equipes e funcionários reais', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByText('Projeto Alpha')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /Criar/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Nova alocação' }))

    expect(screen.getByRole('dialog', { name: 'Nova alocação' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: /Projeto Alpha/ })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Equipe Norte' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Tipo de recurso'), { target: { value: 'EMPLOYEE' } })
    expect(screen.getByRole('option', { name: 'Ana Silva' })).toBeInTheDocument()
    expect(screen.getByLabelText('Recurso')).toHaveValue('')
  })

  it('envia os UUIDs selecionados e atualiza o fluxo após criar uma alocação', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByText('Projeto Alpha')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /Criar/ }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Nova alocação' }))
    fireEvent.change(screen.getByLabelText('Projeto'), { target: { value: project.id } })
    fireEvent.change(screen.getByLabelText('Recurso'), { target: { value: team.id } })
    fireEvent.change(screen.getByLabelText('Início'), { target: { value: '2026-12-03' } })
    fireEvent.change(screen.getByLabelText('Fim'), { target: { value: '2026-12-03' } })
    fireEvent.click(screen.getByRole('button', { name: 'Salvar' }))

    await waitFor(() => expect(screen.getByText('Alocação criada e validada.')).toBeInTheDocument())
    const post = globalThis.fetch.mock.calls.find(([url, options]) => url.includes('/planning/allocations') && options.method === 'POST')
    expect(JSON.parse(post[1].body)).toMatchObject({ projectId: project.id, resourceType: 'TEAM', resourceId: team.id, startDate: '2026-12-03', endDate: '2026-12-03' })
  })

  it('mantém o botão Criar sem seta e fecha o menu por clique externo ou Escape', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByText('Projeto Alpha')).toBeInTheDocument())
    const create = screen.getByRole('button', { name: 'Criar' })
    expect(create.querySelectorAll('svg')).toHaveLength(1)
    fireEvent.click(create)
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    fireEvent.click(create)
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('mantém o menu aberto ao retornar antes do atraso de saída do mouse', async () => {
    render(<PlanningPage />)
    await waitFor(() => expect(screen.getByText('Projeto Alpha')).toBeInTheDocument())
    vi.useFakeTimers()
    const create = screen.getByRole('button', { name: 'Criar' })
    const wrapper = create.parentElement
    fireEvent.click(create)
    fireEvent.mouseLeave(wrapper)
    act(() => vi.advanceTimersByTime(400))
    fireEvent.mouseEnter(wrapper)
    act(() => vi.advanceTimersByTime(200))
    expect(screen.getByRole('menu')).toBeInTheDocument()
    fireEvent.mouseLeave(wrapper)
    act(() => vi.advanceTimersByTime(500))
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
    vi.useRealTimers()
  })
})
