// The Dependencies graph tab: each parameter linked to the IFC conditions and values its query uses,
// grouped by IFC class. Click to highlight, double-click or the open button to go to the parameter.
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Background, BackgroundVariant, Controls, MarkerType, Panel, ReactFlow, ReactFlowProvider, useReactFlow, type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './dependencies.css'
import { FilterXIcon } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { api, call } from '@/api/client'
import { Button } from '@/components/ui/button'
import { matchesFilter } from '@/lib/filter'
import { statusOf } from '@/lib/status'
import { cn } from '@/lib/utils'
import { useLoadedState } from '@/state/mapping'
import { useUi } from '@/state/ui'
import { layoutGraph } from './layout'
import { DepNode, GroupNode, ParamNode, type Emphasis } from './nodes'

const nodeTypes = { param: ParamNode, group: GroupNode, dep: DepNode }

type Selection = { kind: 'param' | 'node', id: string } | null

function Graph() {
  const state = useLoadedState()
  const severities = useUi((s) => s.severities)
  const filterText = useUi((s) => s.filterText)
  const statusFilter = useUi((s) => s.statusFilter)
  const revealParameter = useUi((s) => s.revealParameter)
  const flow = useReactFlow()
  const [selection, setSelection] = useState<Selection>(null)

  const deps = useQuery({
    queryKey: ['dependencies', state.version, state.ifc_schema],
    queryFn: () => call(api.GET('/api/dependencies')),
    placeholderData: keepPreviousData,
  })

  const statuses = useMemo(() => new Map(state.parameters.map((p) => [p.id, statusOf(p.query, severities[p.id])])),
    [state.parameters, severities])
  const shown = useMemo(() => state.parameters
    .filter((p) => matchesFilter(p, statuses.get(p.id)!, filterText, statusFilter)).map((p) => p.id),
  [state.parameters, statuses, filterText, statusFilter])
  const layout = useMemo(() => deps.data && layoutGraph(deps.data, shown), [deps.data, shown])

  // What the selection highlights: the selected node, its links, and the nodes at their other ends.
  const lit = useMemo(() => {
    if (!layout || !selection) return null
    const links = layout.links.filter((l) => (selection.kind === 'param' ? l.parameter : l.node) === selection.id)
    if (!links.length && !layout.params.some((p) => p.id === selection.id) && selection.kind === 'param') return null
    const ids = new Set([selection.id, ...links.flatMap((l) => [l.parameter, l.node])])
    const groups = new Set(layout.groups.filter((g) => g.nodes.some((n) => ids.has(n.node.id))).map((g) => g.ifcClass))
    return { ids, groups, links: new Set(links.map((l) => `${l.parameter}->${l.node}`)) }
  }, [layout, selection])

  const { nodes, edges } = useMemo(() => {
    if (!layout || !deps.data) return { nodes: [] as Node[], edges: [] as Edge[] }
    const emphasisOf = (id: string): Emphasis => (!lit ? 'normal' : lit.ids.has(id) ? 'highlighted' : 'dimmed')
    const byId = new Map(state.parameters.map((p) => [p.id, p]))
    const errors = new Map(deps.data.parameters.map((p) => [p.id, p.error ?? null]))
    const count = (links: { node: string }[]) => {
      const counts = new Map<string, number>()
      for (const l of links) counts.set(l.node, (counts.get(l.node) ?? 0) + 1)
      return counts
    }
    const uses = count(deps.data.links)  // by every parameter, filtered out or not
    const shownUses = count(layout.links)
    const nodes: Node[] = [
      ...layout.params.map((p) => ({
        id: `param:${p.id}`, type: 'param', position: { x: p.x, y: p.y }, width: p.width, height: p.height,
        data: { param: byId.get(p.id)!, status: statuses.get(p.id)!, error: errors.get(p.id) ?? null,
          emphasis: emphasisOf(p.id), onOpen: revealParameter },
      })),
      ...layout.groups.flatMap((g) => [
        { id: `group:${g.ifcClass}`, type: 'group', position: { x: g.x, y: g.y }, width: g.width, height: g.height,
          data: { ifcClass: g.ifcClass, emphasis: !lit ? 'normal' : lit.groups.has(g.ifcClass) ? 'normal' : 'dimmed' },
          selectable: false, zIndex: -1 },
        ...g.nodes.map((n) => ({
          id: `dep:${n.node.id}`, type: 'dep', parentId: `group:${g.ifcClass}`, extent: 'parent' as const,
          position: { x: n.x, y: n.y }, width: n.width, height: n.height,
          data: { node: n.node, uses: uses.get(n.node.id) ?? 0, shown: shownUses.get(n.node.id) ?? 0,
            emphasis: emphasisOf(n.node.id) },
        })),
      ]),
    ]
    const edges: Edge[] = [
      ...layout.links.map((l) => {
        const key = `${l.parameter}->${l.node}`
        const on = lit?.links.has(key)
        return {
          id: key, source: `param:${l.parameter}`, target: `dep:${l.node}`,
          // While something is selected, only the highlighted links keep their labels (less clutter).
          label: l.variables.length && !(lit && !on) ? l.variables.join(', ') : undefined,
          className: cn(on && 'is-highlighted', lit && !on && 'is-dimmed'),
          zIndex: on ? 1 : 0,
        }
      }),
      ...layout.contains.map((c) => ({
        id: `contains:${c.source}->${c.target}`, source: `group:${c.source}`, sourceHandle: 'out',
        target: `group:${c.target}`, targetHandle: 'in', label: 'contains', type: 'smoothstep',
        markerEnd: { type: MarkerType.ArrowClosed }, className: 'is-contains',
      })),
    ]
    return { nodes, edges }
  }, [layout, deps.data, state.parameters, statuses, lit, revealParameter])

  // Fit the graph when what is shown changes (first load, filter, added or deleted parameters).
  const shape = layout ? `${layout.params.length}:${layout.groups.length}:${Math.round(layout.height)}` : ''
  useEffect(() => {
    if (!shape) return
    const frame = requestAnimationFrame(() => { void flow.fitView({ padding: 0.08, maxZoom: 1 }) })
    return () => cancelAnimationFrame(frame)
  }, [shape, flow])

  if (deps.error) return <p className="p-6 text-sm text-danger">Could not build the graph: {deps.error.message}</p>
  if (!layout) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>

  const filtered = filterText.trim() !== '' || statusFilter !== 'all'
  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes}
      nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} edgesFocusable={false}
      minZoom={0.1} maxZoom={2} fitView fitViewOptions={{ padding: 0.08, maxZoom: 1 }}
      onNodeClick={(_, node) => {
        if (node.type === 'param') setSelection({ kind: 'param', id: node.id.slice('param:'.length) })
        else if (node.type === 'dep') setSelection({ kind: 'node', id: node.id.slice('dep:'.length) })
      }}
      onNodeDoubleClick={(_, node) => { if (node.type === 'param') revealParameter(node.id.slice('param:'.length)) }}
      onPaneClick={() => setSelection(null)}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
      <Controls showInteractive={false} fitViewOptions={{ padding: 0.08, maxZoom: 1 }} />
      <Panel position="top-left" className="flex items-center gap-2 rounded-md border bg-card/90 px-2.5 py-1.5 text-xs text-muted-foreground shadow-xs">
        <span>
          {layout.params.length === state.parameters.length
            ? `${state.parameters.length} parameters`
            : `${layout.params.length} of ${state.parameters.length} parameters`}
          {' · '}{layout.groups.reduce((n, g) => n + g.nodes.length, 0)} conditions and values
        </span>
        {filtered && (
          <Button variant="outline" size="xs" onClick={() => { useUi.getState().setFilterText(''); useUi.getState().setStatusFilter('all') }}>
            <FilterXIcon />Clear filter{filterText.trim() ? ` "${filterText.trim()}"` : ''}{statusFilter !== 'all' ? ` (${statusFilter})` : ''}
          </Button>
        )}
      </Panel>
      {!layout.params.length && (
        <Panel position="top-center" className="mt-16 text-sm text-muted-foreground">No parameters match the filter.</Panel>
      )}
    </ReactFlow>
  )
}

export default function DependenciesTab() {
  return (
    <div className="dependency-graph absolute inset-0 overflow-hidden rounded-lg border bg-background">
      <ReactFlowProvider>
        <Graph />
      </ReactFlowProvider>
    </div>
  )
}
