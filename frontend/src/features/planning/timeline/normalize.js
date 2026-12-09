import { assertIsoDate, compareDates, inclusiveDuration } from './calendar'

export function normalizeInterval(value, label = 'interval') {
  const startDate = value?.startDate
  const endDate = value?.endDate
  assertIsoDate(startDate, `${label}.startDate`)
  assertIsoDate(endDate, `${label}.endDate`)
  if (compareDates(endDate, startDate) < 0) throw new RangeError(`${label}.endDate must be on or after startDate`)
  return { ...value, startDate, endDate, durationDays: inclusiveDuration(startDate, endDate) }
}

export function normalizeTransport(transport) {
  if (!transport || typeof transport !== 'object') throw new TypeError('transport must be an object')
  assertIsoDate(transport.startDate, 'transport.startDate')
  const pending = transport.pending === true || transport.durationDays == null || transport.arrivalDate == null
  if (transport.durationDays != null && (!Number.isInteger(transport.durationDays) || transport.durationDays < 1)) throw new RangeError('transport.durationDays must be a positive integer')
  if (!pending) assertIsoDate(transport.arrivalDate, 'transport.arrivalDate')
  return { ...transport, pending, durationDays: pending ? null : transport.durationDays, arrivalDate: pending ? null : transport.arrivalDate }
}

export function transportGeometry(transport, geometryOptions, geometryFunction) {
  const normalized = normalizeTransport(transport)
  if (normalized.pending) return { ...normalized, geometry: null, reason: 'PENDING_DURATION' }
  return { ...normalized, geometry: geometryFunction(normalized.startDate, normalized.arrivalDate, geometryOptions) }
}
