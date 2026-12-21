import { afterEach, describe, expect, it, vi } from 'vitest'
import { createUnifiedProject, deleteDirectTransport, resolveOperation, updateDirectAllocation, updateDirectTransport, updateUnifiedProject, waitForOperation } from './planningApi'

afterEach(() => vi.restoreAllMocks())

describe('cliente REST operacional', () => {
  it('preserva a mesma Idempotency-Key no envio coordenado', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers(), json: async () => ({ persistenceStatus: 'SAVED' }) })
    await createUnifiedProject({ identification: 'Projeto', plannedStartDate: '2026-12-01', plannedEndDate: '2026-12-01', participations: [] }, { idempotencyKey: 'same-key' })
    expect(globalThis.fetch.mock.calls[0][1].headers['Idempotency-Key']).toBe('same-key')
  })

  it('envia revisão e idempotência nas operações de projeto e participação', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers(), json: async () => ({ persistenceStatus: 'SAVED_WITH_CONFLICTS' }) })
    await updateUnifiedProject('project-1', { mode: 'MOVE', expectedProjectRevision: 4, plannedStartDate: '2027-03-05' }, { idempotencyKey: 'move-key', revision: 4 })
    await updateDirectAllocation('allocation-1', { projectId: 'project-1', resourceType: 'TEAM', resourceId: 'team-1', startDate: '2027-03-05', endDate: '2027-03-06', periodMode: 'CUSTOM', expectedRevision: 7 }, { idempotencyKey: 'allocation-key' })
    const projectRequest = globalThis.fetch.mock.calls[0][1]
    const allocationRequest = globalThis.fetch.mock.calls[1][1]
    expect(projectRequest.headers).toMatchObject({ 'Idempotency-Key': 'move-key', 'If-Match': '4' })
    expect(JSON.parse(projectRequest.body)).toMatchObject({ mode: 'MOVE', expectedProjectRevision: 4 })
    expect(allocationRequest.headers['Idempotency-Key']).toBe('allocation-key')
    expect(JSON.parse(allocationRequest.body)).toMatchObject({ expectedRevision: 7, periodMode: 'CUSTOM' })
  })

  it('envia revisão, contexto de projetos e corpo de cancelamento de transporte', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue({ ok: true, status: 200, headers: new Headers(), json: async () => ({}) })
    await updateDirectTransport('transport-1', { resourceType: 'TEAM', resourceId: 'team-1', origin: 'Franca', destination: 'Campinas', startDate: '2027-03-02', durationDays: 2, expectedRevision: 3, originProjectId: 'project-1', destinationProjectId: 'project-2' }, { idempotencyKey: 'transport-key', revision: 3 })
    await deleteDirectTransport('transport-1', { idempotencyKey: 'cancel-key', revision: 4 })
    expect(JSON.parse(globalThis.fetch.mock.calls[0][1].body)).toMatchObject({ expectedRevision: 3, originProjectId: 'project-1', destinationProjectId: 'project-2' })
    expect(JSON.parse(globalThis.fetch.mock.calls[1][1].body)).toEqual({ expectedRevision: 4 })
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
