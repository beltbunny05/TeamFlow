import { describe, expect, it } from 'vitest'
import {
  PERIOD_SCALES,
  addDays,
  compareDates,
  dateRange,
  dateToGeometry,
  dateToX,
  differenceInDays,
  endOfMonth,
  endOfQuarter,
  endOfWeek,
  inclusiveDuration,
  intersectIntervals,
  intervalContinuation,
  intervalWidth,
  isValidIsoDate,
  isWeekend,
  normalizeInterval,
  normalizeTransport,
  periodForDate,
  generatePeriods,
  startOfMonth,
  startOfQuarter,
  startOfWeek,
  todayIso,
  transportGeometry,
  xToDate,
} from './index'

describe('calendar date-only operations', () => {
  it('validates ISO dates without normalizing invalid calendar values', () => {
    expect(isValidIsoDate('2028-02-29')).toBe(true)
    expect(isValidIsoDate('2027-02-29')).toBe(false)
    expect(isValidIsoDate('2027-02-30')).toBe(false)
    expect(isValidIsoDate('2027-2-01')).toBe(false)
  })

  it('handles leap years, month/year boundaries and inclusive durations', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29')
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01')
    expect(addDays('2027-12-31', 1)).toBe('2028-01-01')
    expect(differenceInDays('2028-03-01', '2028-02-28')).toBe(2)
    expect(inclusiveDuration('2027-02-28', '2027-03-01')).toBe(2)
    expect(dateRange('2027-12-30', '2028-01-01')).toEqual(['2027-12-30', '2027-12-31', '2028-01-01'])
  })

  it('compares dates, rejects inverted intervals and identifies weekends', () => {
    expect(compareDates('2027-01-01', '2027-01-02')).toBeLessThan(0)
    expect(() => inclusiveDuration('2027-01-02', '2027-01-01')).toThrow()
    expect(isWeekend('2027-01-02')).toBe(true)
    expect(isWeekend('2027-01-04')).toBe(false)
  })

  it('uses Monday through Sunday for week boundaries and calculates quarters', () => {
    expect(startOfWeek('2027-01-03')).toBe('2026-12-28')
    expect(endOfWeek('2027-01-03')).toBe('2027-01-03')
    expect(startOfMonth('2027-02-15')).toBe('2027-02-01')
    expect(endOfMonth('2027-02-15')).toBe('2027-02-28')
    expect(startOfQuarter('2027-05-15')).toBe('2027-04-01')
    expect(endOfQuarter('2027-05-15')).toBe('2027-06-30')
  })

  it('derives today from an explicit timezone without changing date-only arithmetic', () => {
    const instant = new Date('2024-03-10T04:30:00Z')
    expect(todayIso('America/Sao_Paulo', instant)).toBe('2024-03-10')
    expect(todayIso('America/New_York', instant)).toBe('2024-03-09')
    expect(addDays('2024-03-09', 1)).toBe('2024-03-10')
  })
})

describe('period scales', () => {
  it('generates clipped weekly, monthly and quarterly periods', () => {
    expect(generatePeriods({ from: '2027-01-30', to: '2027-02-02', scale: PERIOD_SCALES.WEEKLY })).toEqual([
      { startDate: '2027-01-30', endDate: '2027-01-31', fullStartDate: '2027-01-25', fullEndDate: '2027-01-31' },
      { startDate: '2027-02-01', endDate: '2027-02-02', fullStartDate: '2027-02-01', fullEndDate: '2027-02-07' },
    ])
    expect(generatePeriods({ from: '2027-02-10', to: '2027-05-02', scale: PERIOD_SCALES.MONTHLY })).toHaveLength(4)
    expect(periodForDate('2027-05-15', PERIOD_SCALES.QUARTERLY)).toMatchObject({ startDate: '2027-04-01', endDate: '2027-06-30' })
  })

  it('supports a custom period and rejects invalid ranges', () => {
    expect(generatePeriods({ from: '2027-01-01', to: '2027-01-31', scale: PERIOD_SCALES.CUSTOM, customRange: { startDate: '2027-01-10', endDate: '2027-01-20' } })).toHaveLength(1)
    expect(() => generatePeriods({ from: '2027-02-01', to: '2027-01-01' })).toThrow()
    expect(() => periodForDate('2027-01-01', PERIOD_SCALES.CUSTOM)).toThrow()
  })
})

describe('timeline geometry', () => {
  const geometry = { originDate: '2027-01-01', dayWidth: 20 }

  it('positions dates and calculates inclusive widths', () => {
    expect(dateToX('2027-01-01', geometry)).toBe(0)
    expect(dateToX('2027-01-03', geometry)).toBe(40)
    expect(intervalWidth('2027-01-03', '2027-01-05', 20)).toBe(60)
  })

  it('converts cell coordinates to dates including exact boundaries', () => {
    expect(xToDate(0, geometry)).toBe('2027-01-01')
    expect(xToDate(19.99, geometry)).toBe('2027-01-01')
    expect(xToDate(20, geometry)).toBe('2027-01-02')
    expect(xToDate(-1, geometry)).toBe('2026-12-31')
  })

  it('clips partial intersections while preserving original dates and continuation flags', () => {
    expect(dateToGeometry('2026-12-30', '2027-01-03', { ...geometry, visibleStartDate: '2027-01-01', visibleEndDate: '2027-01-02' })).toEqual({
      x: 0, width: 40, startDate: '2026-12-30', endDate: '2027-01-03', visibleStartDate: '2027-01-01', visibleEndDate: '2027-01-02', clippedBefore: true, clippedAfter: true,
    })
    expect(dateToGeometry('2027-02-01', '2027-02-02', { ...geometry, visibleStartDate: '2027-01-01', visibleEndDate: '2027-01-31' })).toBeNull()
    expect(intervalContinuation('2026-12-30', '2027-01-03', '2027-01-01', '2027-01-02')).toEqual({ before: true, after: true })
    expect(intersectIntervals({ startDate: '2027-01-02', endDate: '2027-01-05' }, { startDate: '2027-01-04', endDate: '2027-01-06' })).toEqual({ startDate: '2027-01-04', endDate: '2027-01-05' })
  })

  it('rejects invalid dates and dimensions instead of silently correcting them', () => {
    expect(() => dateToX('2027-02-30', geometry)).toThrow()
    expect(() => intervalWidth('2027-01-01', '2027-01-02', 0)).toThrow()
    expect(() => xToDate(Number.NaN, geometry)).toThrow()
  })
})

describe('timeline normalization and transport semantics', () => {
  it('normalizes intervals but preserves the original dates', () => {
    expect(normalizeInterval({ id: 'a', startDate: '2027-01-01', endDate: '2027-01-05' })).toMatchObject({ startDate: '2027-01-01', endDate: '2027-01-05', durationDays: 5 })
  })

  it('does not assign geometry to pending transports', () => {
    const pending = normalizeTransport({ id: 't', startDate: '2027-01-05', durationDays: null, arrivalDate: null, status: 'PENDING' })
    const geometry = { originDate: '2027-01-01', dayWidth: 20 }
    expect(pending).toMatchObject({ pending: true, durationDays: null, arrivalDate: null })
    expect(transportGeometry(pending, { ...geometry, visibleStartDate: '2027-01-01', visibleEndDate: '2027-01-10' }, dateToGeometry)).toMatchObject({ geometry: null, reason: 'PENDING_DURATION' })
    expect(() => normalizeTransport({ startDate: '2027-01-05', durationDays: 0, arrivalDate: '2027-01-05' })).toThrow()
  })
})
