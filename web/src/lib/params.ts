import type { Parameter } from '@/api/client'

/** "Label [unit]", or the id when there is no label. */
export function paramTitle(param: Pick<Parameter, 'id' | 'label' | 'unit'>): string {
  return `${param.label || param.id}${param.unit ? ` [${param.unit}]` : ''}`
}
