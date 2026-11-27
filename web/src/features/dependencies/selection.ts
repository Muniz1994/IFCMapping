// What a selection in the dependency graph highlights. A selection is a set of parameters and/or nodes:
// one clicked parameter, one clicked condition, or the nodes of an inventory item ("Show in graph").
import type { DependencyLink } from '@/api/client'

export interface Selection { params: string[], nodes: string[] }

export interface Highlight {
  /** Parameter ids and node ids to highlight. */
  ids: Set<string>
  /** Highlighted links, as `parameter->node`. */
  links: Set<string>
}

export const linkKey = (l: DependencyLink) => `${l.parameter}->${l.node}`

/**
 * The selected parameters and nodes, their links, and the nodes or parameters at the other ends.
 * `links` and `params` are what the graph shows; null when nothing selected is shown.
 */
export function highlight(selection: Selection | null, links: DependencyLink[], params: string[]): Highlight | null {
  if (!selection) return null
  const shownParams = new Set(params)
  const shownNodes = new Set(links.map((l) => l.node))
  const selParams = selection.params.filter((p) => shownParams.has(p))
  const selNodes = selection.nodes.filter((n) => shownNodes.has(n))
  if (!selParams.length && !selNodes.length) return null
  const hit = links.filter((l) => selParams.includes(l.parameter) || selNodes.includes(l.node))
  return {
    ids: new Set([...selParams, ...selNodes, ...hit.flatMap((l) => [l.parameter, l.node])]),
    links: new Set(hit.map(linkKey)),
  }
}
