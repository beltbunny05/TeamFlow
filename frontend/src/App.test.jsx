import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import App from './App'

beforeEach(() => {
  window.localStorage.clear()
  window.history.replaceState(null, '', '#teams')
  globalThis.fetch = vi.fn().mockImplementation(async (url) => ({
    ok: true,
    json: async () => url.includes('/planning/') ? [] : { content: [] },
  }))
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('workspace navigation', () => {
  it('renders expanded by default with an accessible active section', () => {
    render(<App />)

    const sidebar = screen.getByRole('complementary', { name: 'Navegação principal' })
    expect(sidebar).toHaveAttribute('data-sidebar-mode', 'expanded')
    expect(screen.getByRole('button', { name: 'Equipes' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('button', { name: 'Compactar navegação' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Fechar menu' })).not.toBeInTheDocument()
  })

  it('toggles between expanded and compact modes and persists the preference', () => {
    const { unmount } = render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Compactar navegação' }))
    expect(screen.getByRole('complementary')).toHaveAttribute('data-sidebar-mode', 'compact')
    expect(window.localStorage.getItem('teamflow.sidebar.mode')).toBe('compact')
    expect(screen.getByRole('button', { name: 'Expandir navegação' })).toHaveAttribute('aria-pressed', 'true')

    unmount()
    render(<App />)
    expect(screen.getByRole('complementary')).toHaveAttribute('data-sidebar-mode', 'compact')
    expect(screen.getByText('TF')).toBeInTheDocument()
    expect(screen.getByText('TeamFlow')).toBeInTheDocument()
  })

  it('preserves navigation through the existing hash-based mechanism', () => {
    render(<App />)

    fireEvent.click(screen.getByRole('button', { name: 'Planejamento' }))
    expect(window.location.hash).toBe('#planning')
    expect(screen.getByRole('button', { name: 'Planejamento' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getAllByRole('heading', { name: 'Planejamento', level: 1 })).not.toHaveLength(0)
  })

  it('does not expose a fully hidden navigation state or simulate settings', () => {
    render(<App />)

    expect(screen.getByRole('button', { name: /^Configurações/ })).toBeDisabled()
    expect(screen.getByRole('complementary')).toHaveAttribute('data-sidebar-mode', 'expanded')
    expect(screen.queryByRole('button', { name: /menu/i })).not.toBeInTheDocument()
  })

  it.each([
    ['projects', 'projects', { id: 'project-1', identification: 'Projeto Direto', plannedStartDate: '2027-03-01', plannedEndDate: '2027-03-02', localities: [] }],
    ['teams', 'teams', { id: 'team-1', identification: 'Equipe Direta', totalMembers: 4, composition: [] }],
    ['employees', 'employees', { id: 'employee-1', identification: 'Ana Direta', primaryRole: 'Operação', active: true }],
  ])('abre diretamente o detalhe de %s pelo identificador do hash', async (section, resource, entity) => {
    window.history.replaceState(null, '', `#${section}?entityId=${entity.id}&returnTo=planning`)
    globalThis.fetch = vi.fn().mockImplementation(async (url) => ({
      ok: true,
      json: async () => url.endsWith(`/${resource}/${entity.id}`) ? entity : url.includes(`/${resource}`) ? { content: [entity], totalPages: 1 } : { content: [], totalPages: 1 },
    }))

    render(<App />)

    await waitFor(() => expect(screen.getByRole('heading', { name: entity.identification })).toBeInTheDocument())
  })
})
