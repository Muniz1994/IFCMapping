import { describe, expect, it } from 'vitest'
import type { Parameter } from '@/api/client'
import { matchesFilter } from './filter'
import { statusOf } from './status'

const param = (over: Partial<Parameter> = {}): Parameter => ({
  id: 'AISU006', label: 'Área bruta de construção', unit: 'm²', query: 'SUM(IfcSpace -> Qto.GrossArea)', notes: '', ...over,
})

describe('matchesFilter', () => {
  it('needs every word, in any of id, label, query or notes, ignoring case', () => {
    expect(matchesFilter(param(), 'ok', 'área BRUTA', 'all')).toBe(true)
    expect(matchesFilter(param(), 'ok', 'aisu006 grossarea', 'all')).toBe(true)
    expect(matchesFilter(param({ notes: 'see drawing A3' }), 'ok', 'drawing', 'all')).toBe(true)
    expect(matchesFilter(param(), 'ok', 'área piso', 'all')).toBe(false)
    expect(matchesFilter(param(), 'ok', '   ', 'all')).toBe(true)
  })

  it('filters by status', () => {
    expect(matchesFilter(param(), 'empty', '', 'empty')).toBe(true)
    expect(matchesFilter(param(), 'ok', '', 'empty')).toBe(false)
    expect(matchesFilter(param(), 'warning', '', 'problems')).toBe(true)
    expect(matchesFilter(param(), 'error', '', 'problems')).toBe(true)
    expect(matchesFilter(param(), 'ok', '', 'problems')).toBe(false)
  })

  it('combines text and status', () => {
    expect(matchesFilter(param(), 'error', 'bruta', 'problems')).toBe(true)
    expect(matchesFilter(param(), 'ok', 'bruta', 'problems')).toBe(false)
  })
})

describe('statusOf', () => {
  it('is empty without a query, else follows the worst diagnostic', () => {
    expect(statusOf('  ', 'error')).toBe('empty')
    expect(statusOf('x', 'error')).toBe('error')
    expect(statusOf('x', 'warning')).toBe('warning')
    expect(statusOf('x', 'info')).toBe('ok')
    expect(statusOf('x', null)).toBe('ok')
  })
})
