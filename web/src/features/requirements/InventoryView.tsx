// The Inventory view: every piece of IFC data the mapping needs, by class and category, with how many
// parameters use it, how, and with which values.
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  ChevronRightIcon, RulerIcon, SlidersHorizontalIcon, SquareArrowOutUpRightIcon, TagIcon, TextIcon, WorkflowIcon,
  type LucideIcon,
} from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import { api, call, type Parameter } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { SetBadge } from '@/features/dependencies/nodes'
import { cn } from '@/lib/utils'
import { useLoadedState } from '@/state/mapping'
import { useUi } from '@/state/ui'
import {
  nodeLabel, shownInventory, summarise, typeName, valueText, type ShownClass, type ShownItem, type ShownSet,
  type ShownValue, type Summary,
} from './summary'
import { useShownParameters } from './useShown'

const MAX_VALUES = 12

function Chip({ children, className, title }: { children: ReactNode, className?: string, title?: string }) {
  return (
    <span title={title} className={cn('inline-flex items-center gap-1 rounded-md border bg-card px-1.5 py-0.5 font-mono text-[11px]', className)}>
      {children}
    </span>
  )
}

function Count({ shown, total }: { shown: number, total: number }) {
  return (
    <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
      {shown === total ? total : `${shown} of ${total}`} parameter{total === 1 ? '' : 's'}
    </span>
  )
}

function ShowInGraph({ nodes, what }: { nodes: string[], what: string }) {
  const showInGraph = useUi((s) => s.showInGraph)
  return (
    <Button variant="ghost" size="icon-xs" className="shrink-0" aria-label={`Show ${what} in graph`} title="Show in graph"
      onClick={(e) => { e.stopPropagation(); showInGraph(nodes) }}>
      <WorkflowIcon />
    </Button>
  )
}

function SummaryLine({ s }: { s: Summary }) {
  const part = (n: number, one: string, many: string, extra?: string) =>
    `${n} ${n === 1 ? one : many}${extra ? ` (${extra})` : ''}`
  const items = [
    part(s.classes, 'class', 'classes'),
    part(s.types.standard + s.types.userDefined, 'predefined type', 'predefined types',
      `${s.types.standard} standard, ${s.types.userDefined} user-defined`),
    part(s.attributes, 'attribute', 'attributes'),
    `${part(s.propertySets.standard + s.propertySets.custom, 'property set', 'property sets',
      `${s.propertySets.standard} standard, ${s.propertySets.custom} custom`)} with ${part(s.propertySets.properties, 'property', 'properties')}`,
    `${part(s.quantitySets.sets, 'quantity set', 'quantity sets')} with ${part(s.quantitySets.quantities, 'quantity', 'quantities')}`,
  ]
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 rounded-lg border bg-card px-3 py-2 text-sm" aria-label="Summary">
      {items.map((text) => <span key={text}>{text}</span>)}
    </div>
  )
}

/** The parameters using an item, each with what it uses and a button to open it in Mappings. */
function ParameterList({ item, params }: { item: ShownItem, params: Map<string, Parameter> }) {
  const revealParameter = useUi((s) => s.revealParameter)
  return (
    <ul className="ml-6 flex flex-col gap-1 border-l py-1 pl-3">
      {item.shown.map((id) => {
        const usages = item.item.usages.filter((u) => u.parameter === id)
        const uses = [...new Set(usages.map((u) => `${u.role === 'read' ? 'reads' : 'filters'} ${nodeLabel(u.node)}`))]
        return (
          <li key={id} className="flex min-w-0 items-center gap-2 text-xs">
            <Button variant="ghost" size="icon-xs" aria-label={`Open ${id} in Mappings`} title="Open in Mappings"
              onClick={() => revealParameter(id)}>
              <SquareArrowOutUpRightIcon />
            </Button>
            <span className="shrink-0 font-mono font-semibold">{id}</span>
            <span className="min-w-0 truncate text-muted-foreground" title={params.get(id)?.label}>{params.get(id)?.label}</span>
            <span className="ml-auto shrink-0 truncate font-mono text-[11px] text-muted-foreground" title={uses.join('\n')}>
              {uses.join(' · ')}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function Values({ values }: { values: ShownValue[] }) {
  if (!values.length) return null
  const more = values.length - MAX_VALUES
  return (
    <div className="flex flex-wrap gap-1">
      {values.slice(0, MAX_VALUES).map((v) => (
        <Chip key={valueText(v)} title={`${v.shown.length} parameter(s)`}>
          {valueText(v)}<span className="text-muted-foreground">{v.shown.length}</span>
        </Chip>
      ))}
      {more > 0 && <span className="text-xs text-muted-foreground">+{more} more</span>}
    </div>
  )
}

function ItemRow({ s, params, detail }: { s: ShownItem, params: Map<string, Parameter>, detail?: ReactNode }) {
  const nodes = [...new Set(s.item.usages.filter((u) => s.shown.includes(u.parameter)).map((u) => u.node))]
  return (
    <Collapsible className="group/item">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-2 py-1.5 hover:bg-muted/50">
        <CollapsibleTrigger asChild>
          <button type="button" className="flex min-w-0 items-center gap-1.5 text-left" aria-label={`Parameters using ${s.item.name}`}>
            <ChevronRightIcon className="size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]/item:rotate-90" />
            <span className="font-mono text-sm font-medium">{s.item.name}</span>
          </button>
        </CollapsibleTrigger>
        {s.item.in_standard === false && (
          <Chip className="border-warning/50 text-warning" title={`Not defined by the standard ${s.item.set} template`}>not in standard set</Chip>
        )}
        {detail}
        {s.roles.map((r) => <Chip key={r} className="font-sans text-muted-foreground">{r === 'read' ? 'value read' : 'filter'}</Chip>)}
        <Count shown={s.shown.length} total={s.total} />
        <ShowInGraph nodes={nodes} what={s.item.name} />
        <div className="basis-full pl-5"><Values values={s.values} /></div>
      </div>
      <CollapsibleContent><ParameterList item={s} params={params} /></CollapsibleContent>
    </Collapsible>
  )
}

/** PredefinedType: one row per value, standard or user-defined. */
function Types({ items, params }: { items: ShownItem[], params: Map<string, Parameter> }) {
  return items.flatMap((s) => s.values.map((v) => {
    const op = `${v.op} ${v.value}`
    const nodes = [...new Set(s.item.usages.filter((u) => v.shown.includes(u.parameter) && nodeLabel(u.node).includes(op)).map((u) => u.node))]
    const one: ShownItem = { ...s, shown: v.shown, values: [], item: { ...s.item, name: typeName(v),
      usages: s.item.usages.filter((u) => v.shown.includes(u.parameter) && nodes.includes(u.node)) } }
    return (
      <ItemRow key={valueText(v)} s={{ ...one, total: v.parameters.length }} params={params} detail={<>
        {v.negated && <Chip className="font-sans">not</Chip>}
        {v.op !== '=' && v.op !== null && <Chip>{v.op}</Chip>}
        <Chip className={cn('font-sans', v.literal_kind === 'enum' ? 'border-primary/40 text-primary' : 'border-warning/50 text-warning')}
          title={v.literal_kind === 'enum' ? 'A value of the schema enumeration'
            : 'Not a schema value: the model needs PredefinedType USERDEFINED with this ObjectType'}>
          {v.literal_kind === 'enum' ? 'standard' : 'user-defined'}
        </Chip>
      </>} />
    )
  }))
}

function SetBlock({ set, quantity, params }: { set: ShownSet, quantity: boolean, params: Map<string, Parameter> }) {
  return (
    <div className="overflow-hidden rounded-md border">
      <div className="flex flex-wrap items-center gap-2 border-b bg-muted/60 px-2 py-1.5">
        <span className="font-mono text-sm font-semibold">{set.name}</span>
        <SetBadge standard={set.standard} />
        {!set.standard && <span className="text-xs text-muted-foreground">custom set: may also hold quantities</span>}
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">
          {set.items.length} {quantity ? (set.items.length === 1 ? 'quantity' : 'quantities') : (set.items.length === 1 ? 'property' : 'properties')}
        </span>
      </div>
      <div className="divide-y">
        {set.items.map((s) => (
          <ItemRow key={s.item.id} s={s} params={params} detail={quantity && s.item.quantity_kind
            ? <Chip className="font-sans text-muted-foreground">{s.item.quantity_kind}{s.item.unit ? ` · ${s.item.unit}` : ''}</Chip>
            : undefined} />
        ))}
      </div>
    </div>
  )
}

/** A category inside a class card: a header bar (icon, title, what it covers, count) above its rows. */
function Category({ icon: Icon, title, subtitle, count, sets, children }: {
  icon: LucideIcon, title: string, subtitle?: string, count: string, sets?: boolean, children: ReactNode,
}) {
  return (
    <section className="flex flex-col gap-2" aria-label={title}>
      <header className="flex items-center gap-2 border-b-2 border-primary/30 pb-1.5">
        <Icon className="size-4 shrink-0 text-primary" />
        <h3 className="text-base font-semibold">{title}</h3>
        {subtitle && <span className="font-mono text-xs text-muted-foreground">{subtitle}</span>}
        <span className="ml-auto text-xs text-muted-foreground tabular-nums">{count}</span>
      </header>
      {sets ? <div className="flex flex-col gap-2">{children}</div> : <div className="divide-y rounded-md border">{children}</div>}
    </section>
  )
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

function ClassCard({ c, params }: { c: ShownClass, params: Map<string, Parameter> }) {
  const empty = !c.types.length && !c.attributes.length && !c.propertySets.length && !c.quantitySets.length
  return (
    <Collapsible defaultOpen className="group/class rounded-lg border bg-card">
      <CollapsibleTrigger className="flex w-full items-center gap-2 rounded-t-lg bg-muted/40 px-4 py-3 text-left">
        <ChevronRightIcon className="size-4 text-muted-foreground transition-transform group-data-[state=open]/class:rotate-90" />
        <span className="font-mono text-lg font-bold text-primary">{c.ifcClass}</span>
        {c.contains.length > 0 && <span className="text-xs text-muted-foreground">contains {c.contains.join(', ')}</span>}
        <span className="grow" />
        <Count shown={c.shown.length} total={c.total} />
      </CollapsibleTrigger>
      <CollapsibleContent className="flex flex-col gap-5 border-t px-4 py-4">
        {empty && <p className="text-xs text-muted-foreground">Selected as a whole: no type, attribute, property or quantity of it is used (or their categories are hidden).</p>}
        {c.types.length > 0 && (
          <Category icon={TagIcon} title="Types" subtitle="PredefinedType"
            count={plural(c.types.reduce((n, t) => n + t.values.length, 0), 'value', 'values')}>
            <Types items={c.types} params={params} />
          </Category>
        )}
        {c.attributes.length > 0 && (
          <Category icon={TextIcon} title="Attributes" count={plural(c.attributes.length, 'attribute', 'attributes')}>
            {c.attributes.map((s) => <ItemRow key={s.item.id} s={s} params={params} />)}
          </Category>
        )}
        {c.propertySets.length > 0 && (
          <Category icon={SlidersHorizontalIcon} title="Properties" sets
            count={`${plural(c.propertySets.length, 'set', 'sets')} · ${plural(c.propertySets.reduce((n, p) => n + p.items.length, 0), 'property', 'properties')}`}>
            {c.propertySets.map((set) => <SetBlock key={set.name} set={set} quantity={false} params={params} />)}
          </Category>
        )}
        {c.quantitySets.length > 0 && (
          <Category icon={RulerIcon} title="Quantities" sets
            count={`${plural(c.quantitySets.length, 'set', 'sets')} · ${plural(c.quantitySets.reduce((n, q) => n + q.items.length, 0), 'quantity', 'quantities')}`}>
            {c.quantitySets.map((set) => <SetBlock key={set.name} set={set} quantity params={params} />)}
          </Category>
        )}
      </CollapsibleContent>
    </Collapsible>
  )
}

export function InventoryView() {
  const state = useLoadedState()
  const hidden = useUi((s) => s.hiddenCategories)
  const { shown } = useShownParameters()
  const inventory = useQuery({
    queryKey: ['inventory', state.version, state.ifc_schema],
    queryFn: () => call(api.GET('/api/inventory')),
    placeholderData: keepPreviousData,
  })
  const params = useMemo(() => new Map(state.parameters.map((p) => [p.id, p])), [state.parameters])
  const classes = useMemo(() => inventory.data && shownInventory(inventory.data, shown, hidden), [inventory.data, shown, hidden])

  if (inventory.error) return <p className="p-6 text-sm text-danger">Could not build the inventory: {inventory.error.message}</p>
  if (!classes) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>
  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-3 pb-6">
      <SummaryLine s={summarise(classes)} />
      {!classes.length && <p className="text-sm text-muted-foreground">No parameters match the filter, or none of them has a query yet.</p>}
      {classes.map((c) => <ClassCard key={c.ifcClass} c={c} params={params} />)}
    </div>
  )
}
