import { PlusIcon, SearchIcon, XIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { matchesFilter } from '@/lib/filter'
import { isProblem, statusOf, type StatusFilter } from '@/lib/status'
import { useLoadedState } from '@/state/mapping'
import { useUi } from '@/state/ui'
import { ParamCard } from './ParamCard'
import { ParameterDialog } from './ParameterDialogs'

export function MappingsTab() {
  const state = useLoadedState()
  const severities = useUi((s) => s.severities)
  const filterText = useUi((s) => s.filterText)
  const statusFilter = useUi((s) => s.statusFilter)
  const setFilterText = useUi((s) => s.setFilterText)
  const setStatusFilter = useUi((s) => s.setStatusFilter)
  const reveal = useUi((s) => s.reveal)
  const [adding, setAdding] = useState(false)
  const [highlighted, setHighlighted] = useState<string | null>(null)
  // A revealed parameter stays visible until the filter changes.
  const [forced, setForced] = useState<{ id: string; filter: string } | null>(null)
  const filterKey = `${filterText}\u0000${statusFilter}`

  const items = useMemo(() => state.parameters.map((param) => {
    const status = statusOf(param.query, severities[param.id])
    return { param, status, visible: matchesFilter(param, status, filterText, statusFilter) }
  }), [state.parameters, severities, filterText, statusFilter])

  useEffect(() => {
    if (!reveal) return
    setForced({ id: reveal.id, filter: filterKey })
    setHighlighted(reveal.id)
    const frame = requestAnimationFrame(() => {
      document.getElementById(`param-${reveal.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    })
    const timer = setTimeout(() => setHighlighted(null), 1600)
    return () => {
      cancelAnimationFrame(frame)
      clearTimeout(timer)
    }
    // Only a new reveal request scrolls; filter changes don't.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reveal])

  const filled = items.filter((i) => i.status !== 'empty').length
  const problems = items.filter((i) => isProblem(i.status)).length
  const forcedId = forced && forced.filter === filterKey ? forced.id : null

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative w-64">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={filterText}
            onChange={(e) => setFilterText(e.target.value)}
            placeholder="Filter parameters…"
            aria-label="Filter parameters"
            className="pr-8 pl-8"
          />
          {filterText && (
            <Button variant="ghost" size="icon-xs" className="absolute top-1/2 right-1.5 -translate-y-1/2"
              onClick={() => setFilterText('')} aria-label="Clear filter">
              <XIcon />
            </Button>
          )}
        </div>
        <ToggleGroup type="single" variant="outline" value={statusFilter}
          onValueChange={(value) => value && setStatusFilter(value as StatusFilter)} aria-label="Show">
          {(['all', 'empty', 'problems'] as const).map((value) => (
            <ToggleGroupItem key={value} value={value}
              className="capitalize data-[state=on]:border-primary/60 data-[state=on]:bg-primary/10 data-[state=on]:text-primary">
              {value}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
        <span className="grow" />
        <span className="text-xs text-muted-foreground" aria-live="polite">
          {filled} of {items.length} have a query{problems ? ` · ${problems} with problems` : ''}
        </span>
        <Button variant="ghost" size="sm" onClick={() => setAdding(true)}><PlusIcon />Add parameter</Button>
      </div>
      <div className="flex flex-col gap-2">
        {items.map(({ param, status, visible }) => (
          <div key={param.id} hidden={!visible && param.id !== forcedId}>
            <ParamCard param={param} status={status} highlighted={highlighted === param.id} />
          </div>
        ))}
        {items.every((i) => !i.visible && i.param.id !== forcedId) && (
          <p className="py-8 text-center text-sm text-muted-foreground">No parameters match the filter.</p>
        )}
      </div>
      <ParameterDialog param={null} open={adding} onOpenChange={setAdding} />
    </div>
  )
}
