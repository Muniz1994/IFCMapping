// The Information requirements tab: what IFC data the mapping needs, as an inventory or as a graph,
// with categories to show or hide and the Mappings filter applied to both views.
import { FilterXIcon, ListTreeIcon, WorkflowIcon } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { GraphView } from '@/features/dependencies/GraphView'
import { cn } from '@/lib/utils'
import { useUi, type DataCategory, type RequirementsView } from '@/state/ui'
import { InventoryView } from './InventoryView'

const CATEGORIES: { value: DataCategory, label: string }[] = [
  { value: 'type', label: 'Types' },
  { value: 'attribute', label: 'Attributes' },
  { value: 'property', label: 'Properties' },
  { value: 'quantity', label: 'Quantities' },
]

const ON = 'data-[state=on]:border-primary/60 data-[state=on]:bg-primary/10 data-[state=on]:text-primary'

export default function RequirementsTab() {
  const view = useUi((s) => s.requirementsView)
  const setView = useUi((s) => s.setRequirementsView)
  const hidden = useUi((s) => s.hiddenCategories)
  const toggleCategory = useUi((s) => s.toggleCategory)
  const filterText = useUi((s) => s.filterText.trim())
  const statusFilter = useUi((s) => s.statusFilter)
  // Mount each view on first visit, then keep it (the graph keeps its zoom and selection).
  const [graphOpened, setGraphOpened] = useState(false)
  if (view === 'graph' && !graphOpened) setGraphOpened(true)
  const filtered = filterText !== '' || statusFilter !== 'all'

  return (
    <div className="absolute inset-0 flex flex-col gap-3">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center gap-2">
        <ToggleGroup type="single" variant="outline" value={view} aria-label="View"
          onValueChange={(value) => value && setView(value as RequirementsView)}>
          <ToggleGroupItem value="inventory" className={ON}><ListTreeIcon />Inventory</ToggleGroupItem>
          <ToggleGroupItem value="graph" className={ON}><WorkflowIcon />Graph</ToggleGroupItem>
        </ToggleGroup>
        <ToggleGroup type="multiple" variant="outline" size="sm" aria-label="Categories shown"
          value={CATEGORIES.map((c) => c.value).filter((c) => !hidden.includes(c))}
          onValueChange={(values) => {
            for (const c of CATEGORIES) if (values.includes(c.value) === hidden.includes(c.value)) toggleCategory(c.value)
          }}>
          {CATEGORIES.map((c) => <ToggleGroupItem key={c.value} value={c.value} className={ON}>{c.label}</ToggleGroupItem>)}
        </ToggleGroup>
        <span className="grow" />
        {filtered && (
          <Button variant="outline" size="sm" onClick={() => { useUi.getState().setFilterText(''); useUi.getState().setStatusFilter('all') }}>
            <FilterXIcon />Clear filter{filterText ? ` "${filterText}"` : ''}{statusFilter !== 'all' ? ` (${statusFilter})` : ''}
          </Button>
        )}
      </div>
      <div className="relative min-h-0 grow">
        <div className={cn('absolute inset-0 overflow-y-auto', view !== 'inventory' && 'hidden')}>
          <InventoryView />
        </div>
        {graphOpened && (
          <div className={cn('absolute inset-0', view !== 'graph' && 'hidden')}>
            <GraphView active={view === 'graph'} />
          </div>
        )}
      </div>
    </div>
  )
}
