// Where each node of the dependency graph goes. Two columns: the shown parameters in mapping order on
// the left, and on the right one box per IFC class holding the conditions and values the parameters
// use, in sections by kind of data (Types, Attributes, each standard set, each custom set, Combined).
// Rows, sections and boxes are ordered by the mean row of the parameters linked to them (barycentre),
// so most links stay short; a box comes before the boxes it contains. Pure and deterministic.
import type { DependencyGraph, DependencyLink, DependencyNode } from '@/api/client'

export const PARAM_WIDTH = 300
export const PARAM_HEIGHT = 40
export const ROW_GAP = 8
export const COLUMN_GAP = 240
export const NODE_HEIGHT = 32
export const GROUP_HEADER = 36
export const SECTION_HEADER = 24
export const GROUP_PADDING = 12
export const GROUP_GAP = 28
const CHAR_WIDTH = 7.2
const MIN_NODE_WIDTH = 200
const MAX_NODE_WIDTH = 520

export interface Box { x: number, y: number, width: number, height: number }
export interface PlacedParam extends Box { id: string }
/** x, y relative to its group; `label` is the text to show (without the set name inside a set's section). */
export interface PlacedNode extends Box { node: DependencyNode, label: string }
export interface PlacedSection { key: string, title: string, standard: boolean | null, y: number }
export interface PlacedGroup extends Box { ifcClass: string, nodes: PlacedNode[], sections: PlacedSection[] }

export interface GraphLayout {
  params: PlacedParam[]
  groups: PlacedGroup[]
  links: DependencyLink[]
  contains: { source: string, target: string }[]
  width: number
  height: number
}

const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

/** A node is hidden when it uses data of some categories and all of them are hidden. */
export function hiddenByCategory(node: DependencyNode, hidden: readonly string[]): boolean {
  return node.categories.length > 0 && node.categories.every((c) => hidden.includes(c))
}

/** Section order: the class itself, Types, Attributes, standard sets, custom sets, Combined. */
function sectionRank(key: string, standard: boolean | null): number {
  if (key === 'class') return 0
  if (key === 'type') return 1
  if (key === 'attribute') return 2
  if (key.startsWith('set:')) return standard ? 3 : 4
  return 5
}

export function sectionTitle(key: string): string {
  if (key === 'type') return 'Types'
  if (key === 'attribute') return 'Attributes'
  if (key === 'combined') return 'Combined'
  return key.startsWith('set:') ? key.slice(4) : key
}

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

/** Lay out the graph for the parameters shown (ids, in mapping order), without hidden categories. */
export function layoutGraph(graph: DependencyGraph, shown: string[], hiddenCategories: readonly string[] = []): GraphLayout {
  const row = new Map(shown.map((id, i) => [id, i]))
  const hiddenNodes = new Set(graph.nodes.filter((n) => hiddenByCategory(n, hiddenCategories)).map((n) => n.id))
  const links = graph.links.filter((l) => row.has(l.parameter) && !hiddenNodes.has(l.node))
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
  const labelOf = (n: DependencyNode) => (n.section.startsWith('set:') && n.short_label ? n.short_label : n.label)
  const byOrder = (a: DependencyNode, b: DependencyNode) =>
    bary.get(a.id)! - bary.get(b.id)! || nodeIndex.get(a.id)! - nodeIndex.get(b.id)!

  const x = PARAM_WIDTH + COLUMN_GAP
  let y = 0
  const groups: PlacedGroup[] = orderGroups(groupNames, groupBary, contains).map((ifcClass) => {
    const members = byGroup.get(ifcClass)!
    const sectionsOf = new Map<string, DependencyNode[]>()
    for (const n of members) sectionsOf.set(n.section, [...(sectionsOf.get(n.section) ?? []), n])
    const sections = [...sectionsOf.entries()].map(([key, list]) => ({
      key, list: list.sort(byOrder), standard: list[0].set_standard ?? null,
      bary: mean(list.map((n) => bary.get(n.id)!)),
    })).sort((a, b) => sectionRank(a.key, a.standard) - sectionRank(b.key, b.standard)
      || a.bary - b.bary || a.key.localeCompare(b.key))

    const width = Math.min(MAX_NODE_WIDTH, Math.max(MIN_NODE_WIDTH, ifcClass.length * CHAR_WIDTH + 24,
      ...members.map((n) => labelOf(n).length * CHAR_WIDTH + 48),
      ...sections.map((s) => sectionTitle(s.key).length * CHAR_WIDTH + 96)))
    const placed: PlacedNode[] = []
    const headers: PlacedSection[] = []
    let rowY = GROUP_HEADER
    for (const section of sections) {
      if (section.key !== 'class') {
        headers.push({ key: section.key, title: sectionTitle(section.key), standard: section.standard, y: rowY })
        rowY += SECTION_HEADER
      }
      for (const node of section.list) {
        placed.push({ node, label: labelOf(node), x: GROUP_PADDING, y: rowY, width, height: NODE_HEIGHT })
        rowY += NODE_HEIGHT + ROW_GAP
      }
    }
    const height = rowY - ROW_GAP + GROUP_PADDING
    const group = { ifcClass, x, y, width: width + 2 * GROUP_PADDING, height, nodes: placed, sections: headers }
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
