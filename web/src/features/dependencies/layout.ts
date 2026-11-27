// Where each node of the dependency graph goes. Two columns: the shown parameters in mapping order on
// the left, and on the right one box per IFC class holding the conditions and values the parameters
// use. Rows and boxes are ordered by the mean row of the parameters linked to them (barycentre), so
// most links stay short; a box comes before the boxes it contains. Pure and deterministic.
import type { DependencyGraph, DependencyLink, DependencyNode } from '@/api/client'

export const PARAM_WIDTH = 300
export const PARAM_HEIGHT = 40
export const ROW_GAP = 8
export const COLUMN_GAP = 240
export const NODE_HEIGHT = 32
export const GROUP_HEADER = 36
export const GROUP_PADDING = 12
export const GROUP_GAP = 28
const CHAR_WIDTH = 7.2
const MIN_NODE_WIDTH = 200
const MAX_NODE_WIDTH = 520

export interface Box { x: number, y: number, width: number, height: number }
export interface PlacedParam extends Box { id: string }
export interface PlacedNode extends Box { node: DependencyNode }  // x, y relative to its group
export interface PlacedGroup extends Box { ifcClass: string, nodes: PlacedNode[] }

export interface GraphLayout {
  params: PlacedParam[]
  groups: PlacedGroup[]
  links: DependencyLink[]
  contains: { source: string, target: string }[]
  width: number
  height: number
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

/** Order groups by barycentre, then move each contained group just after its container. */
function orderGroups(groups: string[], bary: Map<string, number>, contains: { source: string, target: string }[]): string[] {
  const order = [...groups].sort((a, b) => bary.get(a)! - bary.get(b)! || groups.indexOf(a) - groups.indexOf(b))
  for (let pass = 0; pass < groups.length; pass++) {  // bounded: a containment cycle can't loop forever
    let moved = false
    for (const { source, target } of contains) {
      const s = order.indexOf(source)
      const t = order.indexOf(target)
      if (s < 0 || t < 0 || t > s) continue
      order.splice(t, 1)
      order.splice(order.indexOf(source) + 1, 0, target)
      moved = true
    }
    if (!moved) break
  }
  return order
}

/** Lay out the graph for the parameters shown (ids, in mapping order). */
export function layoutGraph(graph: DependencyGraph, shown: string[]): GraphLayout {
  const row = new Map(shown.map((id, i) => [id, i]))
  const links = graph.links.filter((l) => row.has(l.parameter))
  const rowsOf = new Map<string, number[]>()
  for (const l of links) rowsOf.set(l.node, [...(rowsOf.get(l.node) ?? []), row.get(l.parameter)!])

  const nodes = graph.nodes.filter((n) => rowsOf.has(n.id))
  const nodeIndex = new Map(graph.nodes.map((n, i) => [n.id, i]))
  const bary = new Map(nodes.map((n) => [n.id, mean(rowsOf.get(n.id)!)]))

  const byGroup = new Map<string, DependencyNode[]>()
  for (const n of nodes) byGroup.set(n.ifc_class, [...(byGroup.get(n.ifc_class) ?? []), n])
  const groupNames = graph.groups.filter((g) => byGroup.has(g))
  const groupBary = new Map(groupNames.map((g) => [g, mean(byGroup.get(g)!.map((n) => bary.get(n.id)!))]))
  const contains = graph.contains.filter((c) => byGroup.has(c.source) && byGroup.has(c.target))

  const params: PlacedParam[] = shown.map((id, i) => ({
    id, x: 0, y: i * (PARAM_HEIGHT + ROW_GAP), width: PARAM_WIDTH, height: PARAM_HEIGHT,
  }))
  const leftHeight = Math.max(0, shown.length * (PARAM_HEIGHT + ROW_GAP) - ROW_GAP)

  const x = PARAM_WIDTH + COLUMN_GAP
  let y = 0
  const groups: PlacedGroup[] = orderGroups(groupNames, groupBary, contains).map((ifcClass) => {
    const members = byGroup.get(ifcClass)!.sort((a, b) =>
      Number(b.kind === 'class') - Number(a.kind === 'class')  // the class itself first
      || bary.get(a.id)! - bary.get(b.id)!
      || nodeIndex.get(a.id)! - nodeIndex.get(b.id)!)
    const width = Math.min(MAX_NODE_WIDTH, Math.max(MIN_NODE_WIDTH, ifcClass.length * CHAR_WIDTH + 24,
      ...members.map((n) => n.label.length * CHAR_WIDTH + 24)))
    const placed = members.map((node, i) => ({
      node, x: GROUP_PADDING, y: GROUP_HEADER + i * (NODE_HEIGHT + ROW_GAP), width, height: NODE_HEIGHT,
    }))
    const height = GROUP_HEADER + members.length * (NODE_HEIGHT + ROW_GAP) - ROW_GAP + GROUP_PADDING
    const group = { ifcClass, x, y, width: width + 2 * GROUP_PADDING, height, nodes: placed }
    y += height + GROUP_GAP
    return group
  })
  const rightHeight = Math.max(0, y - GROUP_GAP)

  // Centre the shorter column against the taller one.
  const shift = (leftHeight - rightHeight) / 2
  if (shift > 0) groups.forEach((g) => { g.y += shift })
  else params.forEach((p) => { p.y -= shift })

  const width = groups.length ? x + Math.max(...groups.map((g) => g.width)) : PARAM_WIDTH
  return { params, groups, links, contains, width, height: Math.max(leftHeight, rightHeight) }
}
