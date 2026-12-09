import { addDays, assertIsoDate, compareDates, endOfMonth, endOfQuarter, endOfWeek, startOfMonth, startOfQuarter, startOfWeek } from './calendar'

export const PERIOD_SCALES = Object.freeze({ WEEKLY: 'weekly', MONTHLY: 'monthly', QUARTERLY: 'quarterly', CUSTOM: 'custom' })

function naturalPeriod(date, scale) {
  if (scale === PERIOD_SCALES.WEEKLY) return { startDate: startOfWeek(date), endDate: endOfWeek(date), fullStartDate: startOfWeek(date), fullEndDate: endOfWeek(date) }
  if (scale === PERIOD_SCALES.MONTHLY) return { startDate: startOfMonth(date), endDate: endOfMonth(date), fullStartDate: startOfMonth(date), fullEndDate: endOfMonth(date) }
  if (scale === PERIOD_SCALES.QUARTERLY) return { startDate: startOfQuarter(date), endDate: endOfQuarter(date), fullStartDate: startOfQuarter(date), fullEndDate: endOfQuarter(date) }
  throw new RangeError(`Unsupported period scale: ${scale}`)
}

function nextPeriod(date, scale) {
  if (scale === PERIOD_SCALES.WEEKLY) return addDays(date, 7)
  if (scale === PERIOD_SCALES.MONTHLY) return addDays(endOfMonth(date), 1)
  if (scale === PERIOD_SCALES.QUARTERLY) return addDays(endOfQuarter(date), 1)
  throw new RangeError(`Unsupported period scale: ${scale}`)
}

export function periodForDate(date, scale = PERIOD_SCALES.MONTHLY, customRange) {
  assertIsoDate(date)
  if (scale === PERIOD_SCALES.CUSTOM) {
    if (!customRange?.startDate || !customRange?.endDate) throw new RangeError('customRange requires startDate and endDate')
    validateRange(customRange.startDate, customRange.endDate)
    return { startDate: customRange.startDate, endDate: customRange.endDate, fullStartDate: customRange.startDate, fullEndDate: customRange.endDate }
  }
  const period = naturalPeriod(date, scale)
  return period
}

export function generatePeriods({ from, to, scale = PERIOD_SCALES.MONTHLY, customRange } = {}) {
  validateRange(from, to)
  if (scale === PERIOD_SCALES.CUSTOM) {
    const custom = periodForDate(from, scale, customRange)
    if (compareDates(custom.startDate, to) > 0 || compareDates(custom.endDate, from) < 0) return []
    return [{ ...custom, startDate: maxDate(custom.startDate, from), endDate: minDate(custom.endDate, to) }]
  }
  const first = naturalPeriod(from, scale)
  const periods = []
  for (let current = first.startDate; compareDates(current, to) <= 0; current = nextPeriod(current, scale)) {
    const full = naturalPeriod(current, scale)
    if (compareDates(full.endDate, from) >= 0) periods.push({ ...full, startDate: maxDate(full.startDate, from), endDate: minDate(full.endDate, to) })
  }
  return periods
}

export function validateRange(from, to) {
  assertIsoDate(from, 'from')
  assertIsoDate(to, 'to')
  if (compareDates(to, from) < 0) throw new RangeError('to must be on or after from')
  return { from, to }
}

function maxDate(left, right) { return compareDates(left, right) >= 0 ? left : right }
function minDate(left, right) { return compareDates(left, right) <= 0 ? left : right }
