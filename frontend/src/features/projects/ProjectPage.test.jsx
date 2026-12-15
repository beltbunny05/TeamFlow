import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { ProjectPage } from './ProjectPage'

const project = {
  id: 'project-1',
  identification: 'Projeto Alfa',
  plannedStartDate: '2027-03-01',
  plannedEndDate: '2027-03-05',
  revision: 3,
  localities: [{ identification: 'Franca' }],
  participations: null,
}

function responseFor(url, options = {}) {
  if (url.includes('/teams') || url.includes('/employees')) return { content: [], totalPages: 1 }
  if (url.includes('/planning/operations/op-1')) return { id: 'op-1', status: 'COMPLETED', result: { persistenceStatus: 'SAVED' } }
  if (url.includes('/planning/projects/project-1') && options.method === 'DELETE') return { id: 'op-1', status: 'PROCESSING' }
  if (url.includes('/projects')) return { content: [project], totalPages: 1 }
  return {}
}

function renderProjectPage() {
  globalThis.fetch = vi.fn().mockImplementation(async (url, options = {}) => ({
    ok: true,
    status: url.includes('/planning/projects/project-1') ? 202 : 200,
    headers: new Headers(),
    json: async () => responseFor(url, options),
  }))
  render(<ProjectPage />)
}

afterEach(() => { cleanup(); vi.restoreAllMocks() })

describe('confirmação de exclusão lógica de projetos', () => {
  it('abre o ConfirmDialog, cancela sem enviar DELETE e devolve o foco', async () => {
    renderProjectPage()
    await waitFor(() => expect(screen.getByText('Projeto Alfa')).toBeInTheDocument())
    const row = screen.getByRole('row', { name: /Projeto Alfa/ })
    row.focus()
    fireEvent.click(row)
    const trigger = screen.getByRole('button', { name: 'Excluir projeto' })
    trigger.focus()
    fireEvent.click(trigger)

    const dialog = screen.getByRole('dialog', { name: 'Excluir projeto' })
    expect(dialog).toHaveTextContent('Projeto Alfa')
    expect(screen.getByRole('button', { name: 'Cancelar' })).toHaveFocus()
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('dialog', { name: 'Excluir projeto' })).not.toBeInTheDocument()
    expect(trigger).toHaveFocus()
    expect(globalThis.fetch.mock.calls.some(([, options]) => options.method === 'DELETE')).toBe(false)
  })

  it('confirma uma única exclusão, acompanha 202 e bloqueia submissão duplicada', async () => {
    renderProjectPage()
    await waitFor(() => expect(screen.getByText('Projeto Alfa')).toBeInTheDocument())
    fireEvent.click(screen.getByRole('row', { name: /Projeto Alfa/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Excluir projeto' }))
    const dialog = screen.getByRole('dialog', { name: 'Excluir projeto' })
    const confirm = within(dialog).getByRole('button', { name: 'Excluir projeto' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)

    expect(confirm).toBeDisabled()
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Excluir projeto' })).not.toBeInTheDocument(), { timeout: 3000 })
    expect(globalThis.fetch.mock.calls.filter(([, options]) => options.method === 'DELETE')).toHaveLength(1)
  })
})
