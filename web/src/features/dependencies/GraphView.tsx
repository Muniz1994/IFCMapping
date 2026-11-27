// The Graph view of the Information requirements tab: each parameter linked to the IFC conditions and
// values its query uses, in a box per IFC class with a section per kind of data. Click to highlight,
// double-click or the open button to go to the parameter.
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import {
  Background, BackgroundVariant, Controls, MarkerType, Panel, ReactFlow, ReactFlowProvider, useReactFlow, type Edge,
  type Node,
} from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import './dependencies.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import { api, call } from '@/api/client'
import { useShownParameters } from '@/features/requirements/useShown'
import { cn } from '@/lib/utils'
import { useLoadedState } from '@/state/mapping'
import { useUi } from '@/state/ui'
import { layoutGraph } from './layout'
import { DepNode, GroupNode, ParamNode, type Emphasis } from './nodes'
import { highlight, linkKey, type Selection } from './selection'

const nodeTypes = { param: ParamNode, group: GroupNode, dep: DepNode }
const FIT = { padding: 0.08, maxZoom: 1 }

function Graph({ active }: { active: boolean }) {
  const state = useLoadedState()
  const revealParameter = useUi((s) => s.revealParameter)
  const hiddenCategories = useUi((s) => s.hiddenCategories)
  const focus = useUi((s) => s.graphFocus)
  const { shown, statuses } = useShownParameters()
  const flow = useReactFlow()
  const [selection, setSelection] = useState<Selection | null>(null)

  const deps = useQuery({
    queryKey: ['dependencies', state.version, state.ifc_schema],
    queryFn: () => call(api.GET('/api/dependencies')),
    placeholderData: keepPreviousData,
  })
  const layout = useMemo(() => deps.data && layoutGraph(deps.data, shown, hiddenCategories),
    [deps.data, shown, hiddenCategories])
  const lit = useMemo(() => layout && highlight(selection, layout.links, shown), [layout, selection, shown])

  // "Show in graph" from the inventory: select those nodes (once per request).
  const [focusSeen, setFocusSeen] = useState(0)
  if (focus && focus.token !== focusSeen) {
    setFocusSeen(focus.token)
    setSelection({ params: [], nodes: focus.nodes })
  }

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
          data: { ifcClass: g.ifcClass, sections: g.sections,
            emphasis: !lit || g.nodes.some((n) => lit.ids.has(n.node.id)) ? 'normal' : 'dimmed' },
          selectable: false, zIndex: -1 },
        ...g.nodes.map((n) => ({
          id: `dep:${n.node.id}`, type: 'dep', parentId: `group:${g.ifcClass}`, extent: 'parent' as const,
          position: { x: n.x, y: n.y }, width: n.width, height: n.height,
          data: { node: n.node, label: n.label, uses: uses.get(n.node.id) ?? 0, shown: shownUses.get(n.node.id) ?? 0,
            emphasis: emphasisOf(n.node.id) },
        })),
      ]),
    ]
    const edges: Edge[] = [
      ...layout.links.map((l) => {
        const key = linkKey(l)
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

  // Fit the graph when what is shown changes (first load, filters, added or deleted parameters), once
  // the view is visible; after "Show in graph", fit the focused nodes instead.
  // Coming back to the view without changes keeps the user's zoom.
  const shape = layout ? `${layout.params.length}:${layout.groups.length}:${Math.round(layout.height)}` : ''
  const fitted = useRef('')
  useEffect(() => {
    if (!shape || !active || fitted.current === shape) return
    const frame = requestAnimationFrame(() => {
      fitted.current = shape
      void flow.fitView(FIT)
    })
    return () => cancelAnimationFrame(frame)
  }, [shape, active, flow])
  useEffect(() => {
    if (!active || !focusSeen || !lit) return
    const ids = [...lit.ids].map((id) => ({ id: id.includes('|') ? `dep:${id}` : `param:${id}` }))
    const frame = requestAnimationFrame(() => { void flow.fitView({ ...FIT, nodes: ids, duration: 300 }) })
    return () => cancelAnimationFrame(frame)
  }, [focusSeen, active, flow])  // eslint-disable-line react-hooks/exhaustive-deps -- only on a new focus request

  if (deps.error) return <p className="p-6 text-sm text-danger">Could not build the graph: {deps.error.message}</p>
  if (!layout) return <p className="p-6 text-sm text-muted-foreground">Loading…</p>

  return (
    <ReactFlow
      nodes={nodes} edges={edges} nodeTypes={nodeTypes}
      nodesDraggable={false} nodesConnectable={false} elementsSelectable={false} edgesFocusable={false}
      minZoom={0.1} maxZoom={2} fitView fitViewOptions={FIT}
      onNodeClick={(_, node) => {
        if (node.type === 'param') setSelection({ params: [node.id.slice('param:'.length)], nodes: [] })
        else if (node.type === 'dep') setSelection({ params: [], nodes: [node.id.slice('dep:'.length)] })
      }}
      onNodeDoubleClick={(_, node) => { if (node.type === 'param') revealParameter(node.id.slice('param:'.length)) }}
      onPaneClick={() => setSelection(null)}
    >
      <Background variant={BackgroundVariant.Dots} gap={20} size={1} />
      <Controls showInteractive={false} fitViewOptions={FIT} />
      <Panel position="top-left" className="rounded-md border bg-card/90 px-2.5 py-1.5 text-xs text-muted-foreground shadow-xs">
        {layout.params.length === state.parameters.length
          ? `${state.parameters.length} parameters`
          : `${layout.params.length} of ${state.parameters.length} parameters`}
        {' · '}{layout.groups.reduce((n, g) => n + g.nodes.length, 0)} conditions and values
      </Panel>
      {!layout.params.length && (
        <Panel position="top-center" className="mt-16 text-sm text-muted-foreground">No parameters match the filter.</Panel>
      )}
    </ReactFlow>
  )
}

export function GraphView({ active }: { active: boolean }) {
  return (
    <div className="dependency-graph absolute inset-0 overflow-hidden rounded-lg border bg-background">
      <ReactFlowProvider>
        <Graph active={active} />
      </ReactFlowProvider>
    </div>
  )
}
