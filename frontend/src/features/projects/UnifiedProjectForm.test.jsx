import { describe, expect, it } from 'vitest'
import { resolveProjectPeriod, toPayload } from './UnifiedProjectForm'

const minimal = { identification: 'Projeto', client: '', description: '', plannedStartDate: '', plannedEndDate: '', localities: [], priority: '', continuousExecution: false, desiredPeople: '', participations: [] }

describe('criação simplificada de projetos', () => {
  it('usa cinco dias inclusivos quando somente o nome é informado', () => {
    expect(toPayload(minimal, '2027-03-01')).toMatchObject({ identification: 'Projeto', plannedStartDate: '2027-03-01', plannedEndDate: '2027-03-05' })
  })

  it('completa início ou término ausente sem criar datas nulas', () => {
    expect(resolveProjectPeriod('2028-02-27', '', '2028-03-01')).toEqual({ startDate: '2028-02-27', endDate: '2028-03-02' })
    expect(resolveProjectPeriod('', '2028-03-02', '2028-03-01')).toEqual({ startDate: '2028-02-27', endDate: '2028-03-02' })
  })

  it('rejeita somente intervalos invertidos', () => {
    expect(() => resolveProjectPeriod('2027-03-05', '2027-03-01', '2027-03-01')).toThrow('data final')
  })
})
