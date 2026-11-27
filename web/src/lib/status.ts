import type { Severity } from '@/api/client'

export type ParamStatus = 'empty' | 'ok' | 'warning' | 'error'
export type StatusFilter = 'all' | 'empty' | 'problems'

/** A parameter's status from its query and its most severe diagnostic. */
export function statusOf(query: string, severity: Severity | null | undefined): ParamStatus {
  if (!query.trim()) return 'empty'
  if (severity === 'error') return 'error'
  if (severity === 'warning') return 'warning'
  return 'ok'
}

export const isProblem = (status: ParamStatus) => status === 'warning' || status === 'error'

/** The most severe of a set of diagnostics. */
export function worst(severities: Severity[]): Severity | null {
  if (severities.includes('error')) return 'error'
  if (severities.includes('warning')) return 'warning'
  if (severities.includes('info')) return 'info'
  return null
}
