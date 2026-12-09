import { addDays, assertIsoDate, compareDates, differenceInDays, inclusiveDuration } from './calendar'

function dimensions({ originDate, dayWidth }) {
  assertIsoDate(originDate, 'originDate')
  if (!Number.isFinite(dayWidth) || dayWidth <= 0) throw new RangeError('dayWidth must be greater than zero')
  return { originDate, dayWidth }
}

function interval(startDate, endDate, prefix = 'interval') {
  assertIsoDate(startDate, `${prefix}.startDate`)
  assertIsoDate(endDate, `${prefix}.endDate`)
  if (compareDates(endDate, startDate) < 0) throw new RangeError(`${prefix}.endDate must be on or after startDate`)
}

export function dateToX(date, { originDate, dayWidth } = {}) {
  const dimensionsValue = dimensions({ originDate, dayWidth })
  assertIsoDate(date)
  return differenceInDays(date, dimensionsValue.originDate) * dimensionsValue.dayWidth
}

export function intervalWidth(startDate, endDate, dayWidth) {
  interval(startDate, endDate)
  if (!Number.isFinite(dayWidth) || dayWidth <= 0) throw new RangeError('dayWidth must be greater than zero')
  return inclusiveDuration(startDate, endDate) * dayWidth
}

export function dateToGeometry(startDate, endDate, { originDate, dayWidth, visibleStartDate, visibleEndDate } = {}) {
  dimensions({ originDate, dayWidth })
  interval(startDate, endDate)
  interval(visibleStartDate, visibleEndDate, 'visible')
  const clipped = intersectIntervals({ startDate, endDate }, { startDate: visibleStartDate, endDate: visibleEndDate })
  if (!clipped) return null
  return {
    x: dateToX(clipped.startDate, { originDate, dayWidth }),
    width: intervalWidth(clipped.startDate, clipped.endDate, dayWidth),
    startDate,
    endDate,
    visibleStartDate: clipped.startDate,
    visibleEndDate: clipped.endDate,
    clippedBefore: compareDates(startDate, visibleStartDate) < 0,
    clippedAfter: compareDates(endDate, visibleEndDate) > 0,
  }
}

export function xToDate(x, { originDate, dayWidth } = {}) {
  dimensions({ originDate, dayWidth })
  if (!Number.isFinite(x)) throw new RangeError('x must be finite')
  return addDays(originDate, Math.floor(x / dayWidth))
}

export function intersectIntervals(left, right) {
  interval(left.startDate, left.endDate, 'left')
  interval(right.startDate, right.endDate, 'right')
  const startDate = compareDates(left.startDate, right.startDate) >= 0 ? left.startDate : right.startDate
  const endDate = compareDates(left.endDate, right.endDate) <= 0 ? left.endDate : right.endDate
  return compareDates(startDate, endDate) <= 0 ? { startDate, endDate } : null
}

export function intervalContinuation(startDate, endDate, visibleStartDate, visibleEndDate) {
  interval(startDate, endDate)
  interval(visibleStartDate, visibleEndDate, 'visible')
  return { before: compareDates(startDate, visibleStartDate) < 0, after: compareDates(endDate, visibleEndDate) > 0 }
}
