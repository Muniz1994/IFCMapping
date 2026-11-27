import type { Parameter } from '@/api/client'
import { isProblem, type ParamStatus, type StatusFilter } from './status'

/**
 * Whether a parameter passes the list filter: the status filter, and every word of the text
 * (ignoring case) appearing in its id, label, query or notes.
 */
export function matchesFilter(param: Parameter, status: ParamStatus, needle: string, filter: StatusFilter): boolean {
  if (filter === 'empty' && status !== 'empty') return false
  if (filter === 'problems' && !isProblem(status)) return false
  const hay = `${param.id} ${param.label} ${param.query} ${param.notes}`.toLowerCase()
  return needle.toLowerCase().split(/\s+/).filter(Boolean).every((word) => hay.includes(word))
}
