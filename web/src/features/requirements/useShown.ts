// The parameters the Information requirements tab shows: the Mappings filter (text and status) applied.
import { useMemo } from 'react'
import { matchesFilter } from '@/lib/filter'
import { statusOf, type ParamStatus } from '@/lib/status'
import { useLoadedState } from '@/state/mapping'
import { useUi } from '@/state/ui'

export function useShownParameters(): { shown: string[], statuses: Map<string, ParamStatus> } {
  const state = useLoadedState()
  const severities = useUi((s) => s.severities)
  const filterText = useUi((s) => s.filterText)
  const statusFilter = useUi((s) => s.statusFilter)
  const statuses = useMemo(() => new Map(state.parameters.map((p) => [p.id, statusOf(p.query, severities[p.id])])),
    [state.parameters, severities])
  const shown = useMemo(() => state.parameters
    .filter((p) => matchesFilter(p, statuses.get(p.id)!, filterText, statusFilter)).map((p) => p.id),
  [state.parameters, statuses, filterText, statusFilter])
  return { shown, statuses }
}
