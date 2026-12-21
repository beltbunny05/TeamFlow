import { PLANNING_API_URL } from '../app/config'
import { request } from './httpClient'

const OPERATION_POLL_INTERVAL = 800
const OPERATION_TIMEOUT = 60_000

export function createIdempotencyKey(prefix = 'teamflow') {
  const suffix = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(16).slice(2)}`
  return `${prefix}-${suffix}`
}

function headers({ idempotencyKey, correlationId, revision } = {}) {
  return {
    ...(idempotencyKey ? { 'Idempotency-Key': idempotencyKey } : {}),
    ...(correlationId ? { 'X-Correlation-Id': correlationId } : {}),
    ...(revision !== undefined && revision !== null ? { 'If-Match': String(revision) } : {}),
  }
}

function operationFrom(result) {
  return result?.id ? result : result?.operation || result
}

export async function createUnifiedProject(payload, options = {}) {
  return request(PLANNING_API_URL, '/planning/projects', { method: 'POST', headers: headers(options), body: JSON.stringify(payload) })
}

export async function updateUnifiedProject(projectId, payload, options = {}) {
  return request(PLANNING_API_URL, `/planning/projects/${projectId}`, { method: 'PUT', headers: headers(options), body: JSON.stringify(payload) })
}

export async function deleteUnifiedProject(projectId, options = {}) {
  return request(PLANNING_API_URL, `/planning/projects/${projectId}`, { method: 'DELETE', headers: headers(options) })
}

export async function restoreUnifiedProject(projectId, options = {}) {
  return request(PLANNING_API_URL, `/planning/projects/${projectId}/restore`, { method: 'POST', headers: headers(options) })
}

export async function createDirectAllocation(payload, options = {}) {
  return request(PLANNING_API_URL, '/planning/direct/allocations', { method: 'POST', headers: headers(options), body: JSON.stringify(payload) })
}

export async function updateDirectAllocation(allocationId, payload, options = {}) {
  return request(PLANNING_API_URL, `/planning/direct/allocations/${allocationId}`, { method: 'PUT', headers: headers(options), body: JSON.stringify(payload) })
}

export async function deleteDirectAllocation(allocationId, options = {}) {
  return request(PLANNING_API_URL, `/planning/direct/allocations/${allocationId}`, { method: 'DELETE', headers: headers(options), body: JSON.stringify(options.body || { expectedRevision: options.revision }) })
}

export async function createDirectTransport(payload, options = {}) {
  return request(PLANNING_API_URL, '/planning/direct/transports', { method: 'POST', headers: headers(options), body: JSON.stringify(payload) })
}

export async function updateDirectTransport(transportId, payload, options = {}) {
  return request(PLANNING_API_URL, `/planning/direct/transports/${transportId}`, { method: 'PUT', headers: headers(options), body: JSON.stringify(payload) })
}

export async function deleteDirectTransport(transportId, options = {}) {
  return request(PLANNING_API_URL, `/planning/direct/transports/${transportId}`, { method: 'DELETE', headers: headers(options), body: JSON.stringify(options.body || { expectedRevision: options.revision }) })
}

export function isPendingOperation(result) {
  return result?.__httpStatus === 202 || ['RECEIVED', 'PROCESSING', 'WAITING_RETRY', 'COMPENSATING'].includes(operationFrom(result)?.status)
}

export function isTerminalOperation(result) {
  return ['COMPLETED', 'COMPENSATED', 'FAILED', 'RECOVERY_REQUIRED'].includes(operationFrom(result)?.status)
}

export async function getOperation(operationId, signal) {
  return request(PLANNING_API_URL, `/planning/operations/${operationId}`, { signal })
}

export async function getOperationByKey(idempotencyKey, signal) {
  return request(PLANNING_API_URL, `/planning/operations/by-key?key=${encodeURIComponent(idempotencyKey)}`, { signal })
}

export async function waitForOperation({ operationId, idempotencyKey, signal, timeout = OPERATION_TIMEOUT, interval = OPERATION_POLL_INTERVAL } = {}) {
  const startedAt = Date.now()
  let latest
  while (Date.now() - startedAt <= timeout) {
    if (signal?.aborted) throw new DOMException('Operação cancelada', 'AbortError')
    latest = operationId ? await getOperation(operationId, signal) : await getOperationByKey(idempotencyKey, signal)
    if (isTerminalOperation(latest)) return latest
    await new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, interval)
      signal?.addEventListener('abort', () => { clearTimeout(timer); reject(new DOMException('Operação cancelada', 'AbortError')) }, { once: true })
    })
  }
  const error = new Error('A operação continua em processamento. Consulte novamente com a mesma chave.')
  error.code = 'OPERATION_POLL_TIMEOUT'
  error.operation = latest
  throw error
}

export async function resolveOperation(result, options = {}) {
  if (!isPendingOperation(result)) return result
  const operation = operationFrom(result)
  return waitForOperation({ ...options, operationId: operation?.id || options.operationId })
}
