const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/
const DAY_MS = 86_400_000

export function isValidIsoDate(value) {
  if (typeof value !== 'string') return false
  const match = ISO_DATE.exec(value)
  if (!match) return false
  const [, year, month, day] = match
  const date = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)))
  return date.getUTCFullYear() === Number(year)
    && date.getUTCMonth() === Number(month) - 1
    && date.getUTCDate() === Number(day)
}

export function assertIsoDate(value, label = 'date') {
  if (!isValidIsoDate(value)) throw new RangeError(`${label} must be a valid ISO calendar date (YYYY-MM-DD)`)
  return value
}

function utcDate(value, label = 'date') {
  assertIsoDate(value, label)
  const [year, month, day] = value.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day))
}

function isoFromUtc(date) {
  return date.toISOString().slice(0, 10)
}

export function compareDates(left, right) {
  return utcDate(left, 'left').getTime() - utcDate(right, 'right').getTime()
}

export function addDays(value, amount) {
  if (!Number.isInteger(amount)) throw new TypeError('amount must be an integer')
  const date = utcDate(value)
  date.setUTCDate(date.getUTCDate() + amount)
  return isoFromUtc(date)
}

export function differenceInDays(later, earlier) {
  return Math.round((utcDate(later, 'later').getTime() - utcDate(earlier, 'earlier').getTime()) / DAY_MS)
}

export function inclusiveDuration(startDate, endDate) {
  const duration = differenceInDays(endDate, startDate) + 1
  if (duration < 1) throw new RangeError('endDate must be on or after startDate')
  return duration
}

export function dateRange(startDate, endDate) {
  const total = inclusiveDuration(startDate, endDate)
  return Array.from({ length: total }, (_, index) => addDays(startDate, index))
}

export function startOfMonth(value) {
  const date = utcDate(value)
  return `${date.getUTCFullYear().toString().padStart(4, '0')}-${(date.getUTCMonth() + 1).toString().padStart(2, '0')}-01`
}

export function endOfMonth(value) {
  const date = utcDate(value)
  date.setUTCMonth(date.getUTCMonth() + 1, 0)
  return isoFromUtc(date)
}

export function startOfWeek(value) {
  const date = utcDate(value)
  const mondayOffset = (date.getUTCDay() + 6) % 7
  date.setUTCDate(date.getUTCDate() - mondayOffset)
  return isoFromUtc(date)
}

export function endOfWeek(value) { return addDays(startOfWeek(value), 6) }

export function startOfQuarter(value) {
  const date = utcDate(value)
  const firstMonth = Math.floor(date.getUTCMonth() / 3) * 3
  return `${date.getUTCFullYear().toString().padStart(4, '0')}-${(firstMonth + 1).toString().padStart(2, '0')}-01`
}

export function endOfQuarter(value) { return addDays(startOfQuarter(addDays(startOfQuarter(value), 92)), -1) }

export function isWeekend(value) {
  const day = utcDate(value).getUTCDay()
  return day === 0 || day === 6
}

export function todayIso(timeZone = 'UTC', now = new Date()) {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) throw new RangeError('now must be a valid Date')
  try {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(now)
    const values = Object.fromEntries(parts.filter(({ type }) => type !== 'literal').map(({ type, value }) => [type, value]))
    const result = `${values.year}-${values.month}-${values.day}`
    assertIsoDate(result, 'today')
    return result
  } catch (error) {
    if (error instanceof RangeError) throw error
    throw new RangeError(`Invalid timezone: ${timeZone}`)
  }
}
