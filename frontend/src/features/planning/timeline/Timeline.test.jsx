import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { navigateToEntity, TimelineControls, TimelinePanel, TimelineView } from './Timeline'

const allocation = (overrides = {}) => ({
  id: 'allocation-1', projectId: 'project-1', resourceType: 'TEAM', resourceId: 'team-1',
  startDate: '2027-03-03', endDate: '2027-03-03', fixed: false, status: 'CONFIRMED', memberIds: [],
  source: 'CONFIRMED', operation: 'RETAIN', ...overrides,
})

const data = (overrides = {}) => ({
  organizationId: 'org-1', from: '2027-03-01', to: '2027-03-05', source: 'CONFIRMED', proposal: null,
  projects: [{ id: 'project-1', identification: 'Projeto Alfa', localities: ['São Paulo'], allocationIds: ['allocation-1'], proposalAllocationIds: [] }],
  teams: [], employees: [], allocations: [allocation()], proposalAllocations: [], transports: [], proposalTransports: [], issues: [], ...overrides,
})

const interactiveData = () => data({
  from: '2027-03-01', to: '2027-03-10',
  projects: [{ id: 'project-1', identification: 'Projeto Alfa', plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-04', revision: 3, localities: [], allocationIds: ['allocation-1', 'allocation-2'], proposalAllocationIds: [] }],
  teams: [{ id: 'team-1', identification: 'Equipe Norte', employeeIds: [], allocationIds: ['allocation-1', 'allocation-2'], proposalAllocationIds: [] }],
  allocations: [allocation({ id: 'allocation-1', startDate: '2027-03-02', endDate: '2027-03-03', revision: 4 }), allocation({ id: 'allocation-2', startDate: '2027-03-05', endDate: '2027-03-06', revision: 5 })],
})

afterEach(cleanup)

describe('estrutura visual da timeline', () => {
  it('renderiza dias, projeto e uma alocação de um único dia', () => {
    render(<TimelineView data={data()} timezone="UTC" />)

    expect(screen.getByRole('region', { name: 'Timeline de projetos' })).toBeInTheDocument()
    expect(screen.getAllByText('Projeto Alfa')).not.toHaveLength(0)
    expect(screen.getAllByText('03')).not.toHaveLength(0)
    expect(document.querySelectorAll('.timeline-allocation')).toHaveLength(1)
    expect(document.querySelector('.timeline-allocation')).toHaveStyle({ width: '72px' })
  })

  it('agrupa o cabeçalho mensal por dias visíveis em um trimestre que atravessa anos', () => {
    render(<TimelineView data={data({ from: '2027-12-30', to: '2028-01-03' })} scale="quarterly" timezone="UTC" />)

    expect(screen.getByText('dezembro de 2027')).toBeInTheDocument()
    expect(screen.getByText('janeiro de 2028')).toBeInTheDocument()
    expect(screen.getByText('qui')).toBeInTheDocument()
    expect(screen.getByText('seg')).toBeInTheDocument()
    expect(document.querySelectorAll('.timeline-month')).toHaveLength(2)
    expect(document.querySelector('.timeline-month')).toHaveStyle({ gridColumn: 'span 2' })
  })

  it('mantém o agrupamento mensal para um intervalo personalizado entre meses', () => {
    render(<TimelineView data={data({ from: '2028-02-28', to: '2028-03-02' })} scale="custom" customRange={{ startDate: '2028-02-28', endDate: '2028-03-02' }} timezone="UTC" />)

    expect(screen.getByText('fevereiro de 2028')).toBeInTheDocument()
    expect(screen.getByText('março de 2028')).toBeInTheDocument()
    expect(document.querySelectorAll('.timeline-month')).toHaveLength(2)
  })

  it('organiza alocações sobrepostas em níveis sem classificá-las como conflito', () => {
    render(<TimelineView data={data({ allocations: [allocation(), allocation({ id: 'allocation-2', startDate: '2027-03-03', endDate: '2027-03-04' })] })} timezone="UTC" />)

    const bars = document.querySelectorAll('.timeline-allocation')
    expect(bars).toHaveLength(2)
    expect(bars[0].style.top).not.toBe(bars[1].style.top)
    expect(document.querySelectorAll('.is-conflict')).toHaveLength(0)
  })

  it('recorta intervalos preservando a data original e representa conflito explícito', () => {
    render(<TimelineView data={data({ allocations: [allocation({ startDate: '2027-02-28', endDate: '2027-03-06' })], issues: [{ id: 'issue-1', severity: 'ALERT', type: 'OVERLAPPING_ALLOCATION', message: 'Conflito', projectId: 'project-1', resourceId: 'team-1', relatedIds: ['allocation-1'], source: 'DIRECT' }] })} timezone="UTC" />)

    const bar = document.querySelector('.timeline-allocation')
    expect(bar).toHaveClass('is-conflict')
    expect(bar).toHaveAttribute('aria-label', expect.stringContaining('2027-02-28'))
    expect(bar).toHaveAttribute('aria-label', expect.stringContaining('2027-03-06'))
    expect(bar).toHaveStyle({ width: '360px' })
  })

  it('sinaliza a alocação principal e a relacionada do mesmo diagnóstico', () => {
    const first = allocation({ id: 'allocation-main' })
    const second = allocation({ id: 'allocation-related', startDate: '2027-03-04', endDate: '2027-03-04' })
    render(<TimelineView data={data({ allocations: [first, second], issues: [{ id: 'issue-1', severity: 'ALERT', type: 'OVERLAPPING_ALLOCATION', projectId: 'project-1', resourceId: 'team-1', relatedIds: ['allocation-related'], source: 'DIRECT' }] })} timezone="UTC" />)

    expect(document.querySelectorAll('.timeline-allocation.is-conflict')).toHaveLength(2)
  })

  it('abre a edição ao clicar ou confirmar uma barra pelo teclado', () => {
    const onAllocationClick = vi.fn()
    render(<TimelineView data={data({ issues: [{ id: 'issue-1', severity: 'ALERT', type: 'OVERLAPPING_ALLOCATION', projectId: 'project-1', resourceId: 'team-1', relatedIds: ['allocation-1'], source: 'DIRECT' }] })} timezone="UTC" onAllocationClick={onAllocationClick} />)
    const bar = screen.getByRole('button', { name: /Projeto Alfa|Compromisso/ })

    fireEvent.click(bar)
    fireEvent.keyDown(bar, { key: 'Enter' })

    expect(onAllocationClick).toHaveBeenCalledTimes(1)
    expect(onAllocationClick).toHaveBeenCalledWith(expect.objectContaining({ id: 'allocation-1' }), expect.objectContaining({ allocations: expect.any(Array) }))
    expect(bar).toHaveClass('is-conflict')
  })

  it('representa transportes confirmados e pendentes sem inventar largura', () => {
    render(<TimelineView data={data({ transports: [
      { id: 'transport-1', resourceType: 'TEAM', resourceId: 'team-1', origin: 'Franca', destination: 'Campinas', startDate: '2027-03-02', durationDays: 2, arrivalDate: '2027-03-03', status: 'CONFIRMED', pending: false, source: 'CONFIRMED' },
      { id: 'transport-2', resourceType: 'TEAM', resourceId: 'team-1', origin: 'Campinas', destination: 'São Paulo', startDate: '2027-03-04', durationDays: null, arrivalDate: null, status: 'PENDING', pending: true, source: 'CONFIRMED' },
    ] })} timezone="UTC" />)

    expect(screen.getByLabelText(/Transporte: Franca para Campinas/)).toHaveStyle({ width: '144px' })
    expect(screen.getByLabelText(/Transporte pendente: Campinas para São Paulo/)).toBeInTheDocument()
  })

  it('abre o menu de transporte pendente sem criar duração visual', () => {
    const onTransportEdit = vi.fn()
    render(<TimelineView data={data({ transports: [{ id: 'transport-pending', resourceType: 'TEAM', resourceId: 'team-1', origin: 'Franca', destination: 'Campinas', startDate: '2027-03-02', durationDays: null, arrivalDate: null, status: 'PENDING', pending: true, revision: 2 }] })} onTransportEdit={onTransportEdit} timezone="UTC" />)

    fireEvent.click(screen.getByLabelText(/Transporte pendente: Franca para Campinas/))
    expect(screen.getByRole('menuitem', { name: 'Editar transporte' })).toBeInTheDocument()
    expect(document.querySelector('.timeline-pending-transport')).toBeInTheDocument()
    expect(document.querySelector('.timeline-transport')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('menuitem', { name: 'Editar transporte' }))
    expect(onTransportEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 'transport-pending', durationDays: null }))
  })

  it('move transporte confirmado com snap diário e persiste somente no drop', async () => {
    const onTimelineMutation = vi.fn().mockResolvedValue(undefined)
    const transport = { id: 'transport-1', resourceType: 'TEAM', resourceId: 'team-1', origin: 'Franca', destination: 'Campinas', startDate: '2027-03-02', durationDays: 2, arrivalDate: '2027-03-03', status: 'CONFIRMED', pending: false, revision: 4, source: 'CONFIRMED' }
    render(<TimelineView data={data({ transports: [transport] })} onTimelineMutation={onTimelineMutation} timezone="UTC" />)
    const marker = screen.getByLabelText(/Transporte: Franca para Campinas/)
    fireEvent.pointerDown(marker, { button: 0, clientX: 100 })
    fireEvent.pointerMove(window, { clientX: 172 })
    expect(onTimelineMutation).not.toHaveBeenCalled()
    fireEvent.pointerUp(window)
    await waitFor(() => expect(onTimelineMutation).toHaveBeenCalledTimes(1))
    expect(onTimelineMutation.mock.calls[0][0]).toEqual([{ kind: 'transport', target: expect.objectContaining({ id: 'transport-1' }), startDate: '2027-03-03', arrivalDate: '2027-03-04', durationDays: 2 }])
  })

  it('exibe conexão contextual somente para transporte associado a projetos', async () => {
    const transport = { id: 'transport-linked', resourceType: 'TEAM', resourceId: 'team-1', origin: 'Franca', destination: 'Campinas', startDate: '2027-03-02', durationDays: 2, arrivalDate: '2027-03-03', status: 'CONFIRMED', pending: false, revision: 1, originProjectId: 'project-1', destinationProjectId: 'project-2' }
    render(<TimelineView data={data({ projects: [{ ...data().projects[0], plannedStartDate: '2027-03-01', plannedEndDate: '2027-03-05' }, { id: 'project-2', identification: 'Projeto Beta', plannedStartDate: '2027-03-04', plannedEndDate: '2027-03-05', allocationIds: [], proposalAllocationIds: [] }], transports: [transport] })} onTransportEdit={vi.fn()} timezone="UTC" />)
    const marker = screen.getByLabelText(/Transporte: Franca para Campinas/)
    expect(document.querySelector('.timeline-connections')).not.toBeInTheDocument()
    fireEvent.mouseEnter(marker)
    await waitFor(() => expect(document.querySelector('.timeline-connections')).toBeInTheDocument())
    fireEvent.mouseLeave(marker)
    await waitFor(() => expect(document.querySelector('.timeline-connections')).not.toBeInTheDocument())
  })

  it('mantém erro separado do estado vazio durante falha de carregamento', async () => {
    const fetcher = vi.fn().mockRejectedValue(new Error('Planning indisponível'))
    render(<TimelinePanel fetcher={fetcher} />)

    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Planning indisponível'))
    expect(screen.queryByText('Nenhum compromisso no período')).not.toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledWith(expect.objectContaining({ from: expect.any(String), to: expect.any(String) }), expect.any(AbortSignal))
  })

  it('não mistura propostas na consulta confirmada', () => {
    render(<TimelineView data={data({ proposalAllocations: [allocation({ id: 'proposal-1', source: 'PROPOSAL' })] })} timezone="UTC" />)

    expect(document.querySelectorAll('.timeline-allocation')).toHaveLength(1)
    expect(screen.queryByText(/planejamento confirmado/i)).not.toBeInTheDocument()
  })

  it('preserva o calendário e a altura mínima quando não há registros', () => {
    render(<TimelineView data={data({ projects: [], allocations: [], transports: [] })} timezone="UTC" />)

    expect(screen.getByText('Nenhum projeto no período')).toBeInTheDocument()
    expect(document.querySelector('.timeline-empty-row')).toHaveStyle({ minHeight: '400px' })
    expect(screen.getByText('01')).toBeInTheDocument()
  })

  it('preserva o modo de período retornado pelo contrato agregado', () => {
    render(<TimelineView data={data({ allocations: [allocation({ periodMode: 'INHERITED' })] })} timezone="UTC" />)

    expect(document.querySelector('.timeline-allocation')).toBeInTheDocument()
  })

  it('renderiza projeto recolhido e expõe participações ao expandir', () => {
    const hierarchical = data({
      projects: [{ id: 'project-1', identification: 'Projeto Alfa', localities: ['São Paulo'], plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-05', revision: 4, allocationIds: ['allocation-1'], proposalAllocationIds: [] }],
    })
    render(<TimelineView data={hierarchical} timezone="UTC" />)

    expect(screen.getByRole('button', { name: 'Expandir recursos' })).toHaveAttribute('aria-expanded', 'false')
    expect(screen.queryByText('Equipe não identificada')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Expandir recursos' }))
    expect(screen.getByText('Equipe não identificada')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Recolher recursos' })).toHaveAttribute('aria-expanded', 'true')
  })

  it('mantém a barra principal de projeto sem recursos e sinaliza a pendência', () => {
    const withoutResources = data({
      projects: [{ id: 'project-1', identification: 'Projeto Vazio', localities: [], plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-05', revision: 1, allocationIds: [], proposalAllocationIds: [] }],
      allocations: [],
    })
    render(<TimelineView data={withoutResources} timezone="UTC" />)

    expect(screen.getAllByText('Projeto Vazio')).not.toHaveLength(0)
    expect(screen.getByText('Sem recursos associados')).toBeInTheDocument()
    expect(document.querySelector('.timeline-allocation.is-project-bar')).toBeInTheDocument()
    expect(document.querySelector('.timeline-allocation.is-conflict')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Expandir recursos' })).not.toBeInTheDocument()
  })

  it('remove revisão técnica da identificação e mantém localidade no tooltip acessível', () => {
    const project = { ...data().projects[0], revision: 7, localities: ['São Paulo'] }
    render(<TimelineView data={data({ projects: [project] })} timezone="UTC" />)

    const label = screen.getByText('Projeto Alfa')
    expect(label).not.toHaveTextContent('rev. 7')
    expect(label).toHaveAttribute('title', 'São Paulo')
  })

  it('indica conflito na coluna quando a barra cadastral está fora do período visível', () => {
    const project = { ...data().projects[0], plannedStartDate: '2027-02-01', plannedEndDate: '2027-02-03' }
    render(<TimelineView data={data({ projects: [project], issues: [{ id: 'issue-1', severity: 'ALERT', type: 'OVERLAPPING_ALLOCATION', message: 'Conflito', projectId: 'project-1', resourceId: 'team-1', relatedIds: ['allocation-1'], source: 'DIRECT' }] })} timezone="UTC" />)

    expect(document.querySelector('.timeline-allocation.is-project-bar')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Conflito no projeto')).toBeInTheDocument()
  })

  it('abre menu contextual por projeto e fecha com Escape', () => {
    const onProjectDelete = vi.fn()
    render(<TimelineView data={data({ projects: [{ ...data().projects[0], plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-05' }] })} timezone="UTC" onProjectDelete={onProjectDelete} />)

    fireEvent.click(document.querySelector('.timeline-allocation.is-project-bar'))
    expect(screen.getByRole('menu', { name: 'Ações de Projeto Alfa' })).toBeInTheDocument()
    expect(screen.getByRole('menuitem', { name: 'Excluir projeto' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('menu')).not.toBeInTheDocument()
  })

  it('navega para a entidade do menu e serializa o contexto do planejamento', () => {
    window.history.replaceState(null, '', '#planning')
    const project = { ...data().projects[0], plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-05' }
    render(<TimelineView data={data({ projects: [project] })} timezone="UTC" onProjectDelete={vi.fn()} onNavigateEntity={navigateToEntity} view="projects" density="balanced" dayWidth={80} resourceWidth={240} />)

    fireEvent.click(document.querySelector('.timeline-allocation.is-project-bar'))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Abrir em Projetos' }))

    const [route, query] = window.location.hash.slice(1).split('?')
    const params = new URLSearchParams(query)
    expect(route).toBe('projects')
    expect(params.get('entityId')).toBe('project-1')
    expect(params.get('returnTo')).toBe('planning')
    expect(params.get('view')).toBe('projects')
    expect(params.get('density')).toBe('balanced')
    expect(params.get('dayWidth')).toBe('80')
    expect(window.history.length).toBeGreaterThan(1)
  })

  it('restaura visão, densidade e projetos expandidos ao retornar ao planejamento', async () => {
    const hierarchical = data({
      projects: [{ id: 'project-1', identification: 'Projeto Alfa', localities: ['São Paulo'], plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-05', allocationIds: ['allocation-1'], proposalAllocationIds: [] }],
      teams: [{ id: 'team-1', identification: 'Equipe Norte', employeeIds: [], allocationIds: ['allocation-1'], proposalAllocationIds: [] }],
    })
    const fetcher = vi.fn().mockResolvedValue(hierarchical)
    render(<TimelinePanel fetcher={fetcher} initialContext={{ from: '2027-03-01', to: '2027-03-05', view: 'projects', density: 'spacious', dayWidth: 88, resourceWidth: 240, scrollLeft: 120, scrollTop: 36, expanded: ['project-1'] }} />)

    await waitFor(() => expect(screen.getByRole('tab', { name: 'Projetos' })).toHaveAttribute('aria-selected', 'true'))
    expect(screen.getByLabelText('Densidade vertical')).toHaveValue('spacious')
    expect(screen.getAllByText('Equipe Norte')).not.toHaveLength(0)
    expect(fetcher).toHaveBeenCalledWith({ from: '2027-03-01', to: '2027-03-05' }, expect.any(AbortSignal))
  })

  it('expõe controles independentes de densidade, zoom e restauração', () => {
    const onPreference = vi.fn()
    const onReset = vi.fn()
    render(<TimelineControls preferences={{ density: 'compact', dayWidth: 72, resourceWidth: 224 }} onPreference={onPreference} onReset={onReset} onToday={vi.fn()} onLocate={vi.fn()} hasCommitment />)

    const density = screen.getByLabelText('Densidade vertical')
    expect(density).toHaveClass('timeline-density-select')
    fireEvent.change(density, { target: { value: 'spacious' } })
    fireEvent.click(screen.getByRole('button', { name: 'Aumentar zoom' }))
    fireEvent.click(screen.getByRole('button', { name: 'Restaurar' }))
    expect(onPreference).toHaveBeenCalledWith('density', 'spacious')
    expect(onPreference).toHaveBeenCalledWith('dayWidth', 80)
    expect(onReset).toHaveBeenCalledOnce()
  })

  it('consulta semana, mês e períodos consecutivos sem buscar ao alternar a visão', async () => {
    const fetcher = vi.fn().mockResolvedValue(data())
    render(<TimelinePanel fetcher={fetcher} initialContext={{ from: '2027-02-15', to: '2027-02-28', scale: 'monthly' }} />)
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))

    fireEvent.click(screen.getByRole('button', { name: 'Semana' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
    expect(fetcher.mock.calls[1][0]).toEqual({ from: '2027-02-15', to: '2027-02-21' })
    fireEvent.click(screen.getByRole('button', { name: 'Próximo período' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(3))
    expect(fetcher.mock.calls[2][0]).toEqual({ from: '2027-02-22', to: '2027-02-28' })
    fireEvent.click(screen.getByRole('button', { name: 'Mês' }))
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(4))
    expect(fetcher.mock.calls[3][0]).toEqual({ from: '2027-02-01', to: '2027-02-28' })
  })

  it('aceita intervalo personalizado e busca somente após um intervalo válido', async () => {
    const fetcher = vi.fn().mockResolvedValue(data())
    render(<TimelinePanel fetcher={fetcher} initialContext={{ from: '2028-02-01', to: '2028-02-29', scale: 'monthly' }} />)
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByRole('button', { name: 'Personalizado' }))
    await waitFor(() => expect(screen.getByLabelText('Início do período personalizado')).toBeInTheDocument())
    const callsBeforeInput = fetcher.mock.calls.length
    fireEvent.change(screen.getByLabelText('Início do período personalizado'), { target: { value: '2028-03-01' } })
    expect(fetcher).toHaveBeenCalledTimes(callsBeforeInput)
    fireEvent.change(screen.getByLabelText('Fim do período personalizado'), { target: { value: '2028-03-02' } })
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(callsBeforeInput + 1))
    expect(fetcher.mock.calls.at(-1)[0]).toEqual({ from: '2028-03-01', to: '2028-03-02' })
  })

  it('move uma barra por dias inteiros somente ao concluir o arraste', async () => {
    const onTimelineMutation = vi.fn().mockResolvedValue(undefined)
    render(<TimelineView data={interactiveData()} onTimelineMutation={onTimelineMutation} />)
    const bar = screen.getByRole('button', { name: /Projeto Alfa · 2027-03-02/ })
    fireEvent.pointerDown(bar, { button: 0, clientX: 100 })
    fireEvent.pointerMove(window, { clientX: 135 })
    expect(onTimelineMutation).not.toHaveBeenCalled()
    fireEvent.pointerMove(window, { clientX: 172 })
    expect(onTimelineMutation).not.toHaveBeenCalled()
    fireEvent.pointerUp(window)
    await waitFor(() => expect(onTimelineMutation).toHaveBeenCalledTimes(1))
    expect(onTimelineMutation.mock.calls[0][0]).toEqual([{ kind: 'project', target: expect.objectContaining({ id: 'project-1' }), mode: 'MOVE', startDate: '2027-03-03', endDate: '2027-03-05' }])
  })

  it('redimensiona pela extremidade direita e mantém duração mínima de um dia', async () => {
    const onTimelineMutation = vi.fn().mockResolvedValue(undefined)
    render(<TimelineView data={interactiveData()} onTimelineMutation={onTimelineMutation} />)
    const bar = screen.getByRole('button', { name: /Projeto Alfa · 2027-03-02/ })
    fireEvent.click(bar)
    const handle = bar.querySelector('[data-resize-handle="resize-end"]')
    fireEvent.pointerDown(handle, { button: 0, clientX: 100 })
    fireEvent.pointerMove(window, { clientX: 172 })
    fireEvent.pointerUp(window)
    await waitFor(() => expect(onTimelineMutation).toHaveBeenCalledTimes(1))
    expect(onTimelineMutation.mock.calls[0][0][0]).toMatchObject({ mode: 'RESIZE', startDate: '2027-03-02', endDate: '2027-03-05' })
  })

  it('mantém as alças ocultas até a seleção explícita', () => {
    render(<TimelineView data={interactiveData()} />)
    const bar = screen.getByRole('button', { name: /Projeto Alfa · 2027-03-02/ })
    fireEvent.mouseEnter(bar)
    expect(bar).not.toHaveClass('is-selected')
    fireEvent.click(bar)
    expect(bar).toHaveClass('is-selected')
  })

  it('diferencia participações com ícone de pessoa sem alterar a barra do projeto', () => {
    const integrated = interactiveData({
      teams: [{ id: 'team-1', identification: 'Equipe Norte', employeeIds: [], allocationIds: ['allocation-1', 'allocation-2'], proposalAllocationIds: [] }],
      projects: [{ ...interactiveData().projects[0], allocationIds: ['allocation-1', 'allocation-2'] }],
    })
    render(<TimelineView data={integrated} />)
    fireEvent.click(screen.getByRole('button', { name: 'Expandir recursos' }))
    expect(document.querySelectorAll('.timeline-participation-icon')).toHaveLength(2)
    expect(document.querySelector('.timeline-allocation.is-project-bar .timeline-participation-icon')).not.toBeInTheDocument()
  })

  it('conecta projeto e participação somente quando a participação está visível', async () => {
    const integrated = interactiveData({
      teams: [{ id: 'team-1', identification: 'Equipe Norte', employeeIds: [], allocationIds: ['allocation-1'], proposalAllocationIds: [] }],
      projects: [{ ...interactiveData().projects[0], allocationIds: ['allocation-1'] }],
    })
    const scrollRef = { current: null }
    render(<TimelineView data={integrated} scrollRef={scrollRef} />)
    const projectBar = screen.getByRole('button', { name: /Projeto Alfa · 2027-03-02/ })
    fireEvent.mouseEnter(projectBar)
    expect(document.querySelector('.timeline-connections')).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Expandir recursos' }))
    await waitFor(() => expect(screen.getAllByText('Equipe Norte').length).toBeGreaterThan(0))
    fireEvent.mouseEnter(projectBar)
    await waitFor(() => expect(document.querySelector('.timeline-connections polyline')).toBeInTheDocument())
    fireEvent.mouseLeave(projectBar)
    await waitFor(() => expect(document.querySelector('.timeline-connections polyline')).not.toBeInTheDocument())
  })

  it('seleciona intervalo na mesma linha com Cmd/Ctrl e movimenta cada participação uma vez', async () => {
    const onTimelineMutation = vi.fn().mockResolvedValue(undefined)
    render(<TimelineView data={interactiveData()} view="teams" onTimelineMutation={onTimelineMutation} />)
    const bars = screen.getAllByRole('button', { name: /Projeto Alfa · 2027-03/ })
    fireEvent.click(bars[0], { shiftKey: true })
    fireEvent.click(bars[1], { ctrlKey: true })
    expect(document.querySelectorAll('.timeline-allocation.is-selected')).toHaveLength(2)
    fireEvent.pointerDown(bars[1], { button: 0, clientX: 100 })
    fireEvent.pointerMove(window, { clientX: 172 })
    fireEvent.pointerUp(window)
    await waitFor(() => expect(onTimelineMutation).toHaveBeenCalledTimes(1))
    expect(onTimelineMutation.mock.calls[0][0]).toHaveLength(2)
    expect(new Set(onTimelineMutation.mock.calls[0][0].map((command) => command.target.id))).toEqual(new Set(['allocation-1', 'allocation-2']))
  })

  it('cancela a prévia com Escape sem persistir', () => {
    const onTimelineMutation = vi.fn().mockResolvedValue(undefined)
    render(<TimelineView data={interactiveData()} onTimelineMutation={onTimelineMutation} />)
    const bar = screen.getByRole('button', { name: /Projeto Alfa · 2027-03-02/ })
    fireEvent.pointerDown(bar, { button: 0, clientX: 100 })
    fireEvent.pointerMove(window, { clientX: 172 })
    fireEvent.keyDown(window, { key: 'Escape' })
    fireEvent.pointerUp(window)
    expect(onTimelineMutation).not.toHaveBeenCalled()
    expect(document.querySelector('.timeline-allocation.is-preview')).not.toBeInTheDocument()
  })

  it('aplica busca e filtros locais sem nova requisição ao backend', async () => {
    const fetcher = vi.fn().mockResolvedValue(data({
      projects: [
        { id: 'project-1', identification: 'Projeto Alfa', plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-03', allocationIds: ['allocation-1'], proposalAllocationIds: [] },
        { id: 'project-2', identification: 'Projeto Beta', plannedStartDate: '2027-03-02', plannedEndDate: '2027-03-03', allocationIds: [], proposalAllocationIds: [] },
      ],
      issues: [{ id: 'issue-1', severity: 'ALERT', type: 'OVERLAPPING_ALLOCATION', projectId: 'project-1', resourceId: 'team-1', relatedIds: ['allocation-1'], source: 'DIRECT' }],
    }))
    render(<TimelinePanel fetcher={fetcher} />)
    await waitFor(() => expect(screen.getAllByText('Projeto Beta')).not.toHaveLength(0))
    fireEvent.change(screen.getByLabelText('Buscar na timeline'), { target: { value: 'Beta' } })
    expect(screen.getAllByText('Projeto Beta')).not.toHaveLength(0)
    expect(screen.queryByText('Projeto Alfa')).not.toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Buscar na timeline'), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Filtros' }))
    fireEvent.click(screen.getByLabelText('Com conflitos'))
    expect(screen.getAllByText('Projeto Alfa')).not.toHaveLength(0)
    expect(screen.queryByText('Projeto Beta')).not.toBeInTheDocument()
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('permite ajustar a coluna de projetos por teclado', () => {
    const onChange = vi.fn()
    render(<TimelineView data={data()} timezone="UTC" resourceWidth={224} onResourceWidthChange={onChange} />)

    fireEvent.keyDown(screen.getByRole('separator', { name: 'Largura da coluna de projetos' }), { key: 'ArrowRight' })
    expect(onChange).toHaveBeenCalledWith(232)
  })

  it('localiza uma posição solicitada sem alterar as datas do contrato', async () => {
    const scrollRef = { current: null }
    render(<TimelineView data={data()} timezone="UTC" scrollRef={scrollRef} positionRequest={{ date: '2027-03-04', token: 'future' }} />)
    Object.defineProperty(scrollRef.current, 'clientWidth', { configurable: true, value: 400 })
    await waitFor(() => expect(scrollRef.current.scrollLeft).toBeGreaterThanOrEqual(0))
    expect(screen.getByLabelText(/2027-03-03 a 2027-03-03/)).toBeInTheDocument()
  })

  it('transforma a mesma alocação coletiva em linhas de equipe e funcionário sem duplicá-la', () => {
    const integrated = data({
      teams: [{ id: 'team-1', identification: 'Equipe Norte', employeeIds: ['employee-1'], allocationIds: ['allocation-1'], proposalAllocationIds: [] }],
      employees: [{ id: 'employee-1', identification: 'Ana Silva', primaryRole: 'Técnica', initialLocation: 'Franca', teamIds: ['team-1'], allocationIds: ['allocation-1'], proposalAllocationIds: [], unavailability: [] }],
      allocations: [allocation({ memberIds: ['employee-1'] })],
    })
    const { rerender } = render(<TimelineView data={integrated} view="teams" timezone="UTC" />)
    expect(screen.getByText('Equipe Norte')).toBeInTheDocument()
    expect(screen.getByLabelText(/Projeto Alfa/)).toBeInTheDocument()
    expect(document.querySelectorAll('.timeline-allocation')).toHaveLength(1)
    rerender(<TimelineView data={integrated} view="employees" timezone="UTC" />)
    expect(screen.getByText('Ana Silva')).toBeInTheDocument()
    expect(document.querySelectorAll('.timeline-allocation')).toHaveLength(1)
  })

  it('alterna as visões sem buscar novamente o agregado', async () => {
    const fetcher = vi.fn().mockResolvedValue(data({ teams: [{ id: 'team-1', identification: 'Equipe Norte', employeeIds: [], allocationIds: ['allocation-1'], proposalAllocationIds: [] }] }))
    render(<TimelinePanel fetcher={fetcher} />)
    await waitFor(() => expect(screen.getByRole('tab', { name: 'Projetos' })).toHaveAttribute('aria-selected', 'true'))
    fireEvent.click(screen.getByRole('tab', { name: 'Equipes' }))
    fireEvent.click(screen.getByRole('tab', { name: 'Funcionários' }))
    expect(fetcher).toHaveBeenCalledTimes(1)
  })

  it('refaz a consulta agregada quando a operação de edição confirma a atualização', async () => {
    const fetcher = vi.fn().mockResolvedValue(data())
    const { rerender } = render(<TimelinePanel fetcher={fetcher} refreshKey={0} />)
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(1))
    rerender(<TimelinePanel fetcher={fetcher} refreshKey={1} />)
    await waitFor(() => expect(fetcher).toHaveBeenCalledTimes(2))
  })
})
