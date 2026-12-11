import { afterEach, describe, expect, it, vi } from 'vitest'
import { createUnifiedProject, resolveOperation, waitForOperation } from './planningApi'

afterEach(() => vi.restoreAllMocks())

describe('cliente REST operacional', () => {
  it('preserva a mesma Idempotency-Key no envio coordenado', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers(), json: async () => ({ persistenceStatus: 'SAVED' }) })
    await createUnifiedProject({ identification: 'Projeto', plannedStartDate: '2026-12-01', plannedEndDate: '2026-12-01', participations: [] }, { idempotencyKey: 'same-key' })
    expect(globalThis.fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe('same-key')
  })

  it('acompanha 202 até estado terminal', async () => {
    globalThis.fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, status: 202, headers: new Headers(), json: async () => ({ id: 'operation-1', status: 'PROCESSING' }) })
      .mockResolvedValueOnce({ ok: true, status: 200, headers: new Headers(), json: async () => ({ id: 'operation-1', status: 'COMPLETED', result: { persistenceStatus: 'SAVED' } }) })
    const result = await resolveOperation(await createUnifiedProject({}, { idempotencyKey: 'key-202' }), { idempotencyKey: 'key-202', interval: 0 })
    expect(result.status).toBe('COMPLETED')
    expect(globalThis.fetch).toHaveBeenCalledTimes(2)
  })

  it('permite cancelamento do polling sem cancelar a operação do servidor', async () => {
    const controller = new AbortController()
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers(), json: async () => ({ id: 'operation-1', status: 'PROCESSING' }) })
    const pending = waitForOperation({ operationId: 'operation-1', signal: controller.signal, interval: 1000 })
    controller.abort()
    await expect(pending).rejects.toMatchObject({ name: 'AbortError' })
  })
})
