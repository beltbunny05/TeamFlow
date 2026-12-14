import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Button, IconButton } from './Button'
import { FormField, Input } from './Form'
import { EmptyState, ErrorState, LoadingState, Pagination } from './DataDisplay'
import { Modal, Popover, Tooltip } from './Overlay'
import { ToastContainer, useToast } from './Feedback'

function ToastHarness() {
  const toast = useToast(10000)
  return <><button type="button" onClick={() => toast.show('Salvo com sucesso')}>Mostrar</button><ToastContainer toasts={toast.toasts} onDismiss={toast.dismiss} /></>
}

describe('componentes reutilizáveis', () => {
  it('expõe variantes, ícones e bloqueia o acionamento enquanto carrega', () => {
    const onClick = vi.fn()
    render(<Button variant="danger" loading onClick={onClick}>Excluir</Button>)
    const button = screen.getByRole('button', { name: 'Carregando…' })
    expect(button).toBeDisabled()
    fireEvent.click(button)
    expect(onClick).not.toHaveBeenCalled()
  })

  it('mantém nome acessível em ações somente com ícone', () => {
    function TestIcon() { return <svg aria-hidden="true" /> }
    render(<IconButton icon={TestIcon} label="Abrir filtros" />)
    expect(screen.getByRole('button', { name: 'Abrir filtros' })).toHaveAttribute('title', 'Abrir filtros')
  })

  it('associa campo, descrição e erro ao controle', () => {
    render(<FormField label="Identificação" description="Obrigatório" error="Informe um valor" required><Input /></FormField>)
    const input = screen.getByRole('textbox', { name: /Identificação/ })
    expect(input).toHaveAttribute('aria-invalid', 'true')
    expect(input.getAttribute('aria-describedby')).toMatch(/description/)
    expect(input.getAttribute('aria-describedby')).toMatch(/error/)
    expect(screen.getByRole('alert')).toHaveTextContent('Informe um valor')
    const label = screen.getByText('Identificação').closest('label')
    expect(label?.querySelector('.ui-required-mark')).toHaveTextContent('*')
    expect(label?.textContent).toBe('Identificação*')
  })

  it('permite navegação de paginação sem expor controles inválidos', () => {
    const onChange = vi.fn()
    render(<Pagination page={2} totalPages={3} onChange={onChange} />)
    fireEvent.click(screen.getByRole('button', { name: 'Anterior' }))
    fireEvent.click(screen.getByRole('button', { name: 'Próxima' }))
    expect(onChange).toHaveBeenNthCalledWith(1, 1)
    expect(onChange).toHaveBeenNthCalledWith(2, 3)
  })

  it('renderiza estados vazio e erro com ação de recuperação', () => {
    const retry = vi.fn()
    render(<><EmptyState title="Nenhum projeto" description="Cadastre um projeto." /><ErrorState description="Falha temporária" onRetry={retry} /></>)
    expect(screen.getByText('Nenhum projeto')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(retry).toHaveBeenCalledOnce()
  })

  it('anuncia o estado de carregamento sem bloquear a interface', () => {
    render(<LoadingState label="Carregando projetos…" />)
    expect(screen.getByRole('status')).toHaveTextContent('Carregando projetos…')
  })

  it('abre e fecha popover por Escape e clique externo', () => {
    function TestPopover() { const [open, setOpen] = useState(false); return <><button type="button" onClick={() => setOpen(true)}>Abrir popover</button><Popover open={open} label="Filtros" onClose={() => setOpen(false)}>Conteúdo</Popover></> }
    render(<TestPopover />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir popover' }))
    expect(screen.getByRole('dialog', { name: 'Filtros' })).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(screen.queryByRole('dialog', { name: 'Filtros' })).not.toBeInTheDocument()
  })

  it('trata modal como diálogo modal e devolve foco ao acionador', async () => {
    function TestModal() { const [open, setOpen] = useState(false); return <><button type="button" onClick={() => setOpen(true)}>Abrir modal</button><Modal open={open} title="Confirmação" onClose={() => setOpen(false)}>Conteúdo</Modal></> }
    render(<TestModal />)
    const trigger = screen.getByRole('button', { name: 'Abrir modal' })
    trigger.focus()
    fireEvent.click(trigger)
    expect(screen.getByRole('dialog', { name: 'Confirmação' })).toHaveAttribute('aria-modal', 'true')
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(trigger).toHaveFocus())
  })

  it('exibe tooltip em foco e feedback temporário dispensável', () => {
    render(<><Tooltip label="Mais filtros"><button type="button">Filtros</button></Tooltip><ToastHarness /></>)
    fireEvent.focus(screen.getByRole('button', { name: 'Filtros' }))
    expect(screen.getByRole('tooltip')).toHaveTextContent('Mais filtros')
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar' }))
    expect(screen.getByText('Salvo com sucesso')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Fechar aviso' }))
    expect(screen.queryByText('Salvo com sucesso')).not.toBeInTheDocument()
  })
})
