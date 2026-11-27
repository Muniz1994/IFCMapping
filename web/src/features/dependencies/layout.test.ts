import { describe, expect, it } from 'vitest'
import type { DependencyGraph, DependencyNode } from '@/api/client'
import { layoutGraph } from './layout'

const node = (ifc_class: string, kind: DependencyNode['kind'], label: string): DependencyNode =>
  ({ id: `${ifc_class}|${kind}|${label}`, ifc_class, kind, label })

const A = node('IfcSpace', 'condition', 'PredefinedType = "A"')
const B = node('IfcSpace', 'condition', 'PredefinedType = "B"')
const AREA = node('IfcSpace', 'value', '-> Qto_SpaceBaseQuantities.GrossFloorArea')
const BUILDING = node('IfcBuilding', 'class', 'IfcBuilding')
const ELEV = node('IfcBuildingStorey', 'condition', 'Elevation >= 0')

const link = (parameter: string, n: DependencyNode, variables: string[] = []) => ({ parameter, node: n.id, variables })

// P1 uses B, P2 uses the storeys, P3 uses A; everyone but P2 reads the area.
const graph: DependencyGraph = {
  version: 1,
  parameters: ['P1', 'P2', 'P3', 'P4'].map((id) => ({ id, error: null })),
  groups: ['IfcSpace', 'IfcBuildingStorey', 'IfcBuilding'],
  nodes: [A, B, AREA, ELEV, BUILDING],
  links: [link('P1', B), link('P1', AREA), link('P2', BUILDING), link('P2', ELEV), link('P3', A), link('P3', AREA)],
  contains: [{ source: 'IfcBuilding', target: 'IfcBuildingStorey' }],
}
const ALL = ['P1', 'P2', 'P3', 'P4']
const labels = (g: ReturnType<typeof layoutGraph>['groups'][number]) => g.nodes.map((n) => n.node.label)

describe('layoutGraph', () => {
  it('puts parameters in one column in mapping order', () => {
    const layout = layoutGraph(graph, ALL)
    expect(layout.params.map((p) => p.id)).toEqual(ALL)
    expect(new Set(layout.params.map((p) => p.x))).toEqual(new Set([0]))
    const ys = layout.params.map((p) => p.y)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
  })

  it('orders rows by the mean row of their parameters', () => {
    const space = layoutGraph(graph, ALL).groups.find((g) => g.ifcClass === 'IfcSpace')!
    // B: row 0; area: rows 0 and 2 (mean 1); A: row 2
    expect(labels(space)).toEqual(['PredefinedType = "B"', '-> Qto_SpaceBaseQuantities.GrossFloorArea', 'PredefinedType = "A"'])
  })

  it('puts a box before the boxes it contains, and the class node first', () => {
    const order = layoutGraph(graph, ALL).groups.map((g) => g.ifcClass)
    expect(order.indexOf('IfcBuilding')).toBeLessThan(order.indexOf('IfcBuildingStorey'))
    const reversed = layoutGraph({ ...graph, nodes: [...graph.nodes, node('IfcBuilding', 'condition', 'Name = "x"')],
      links: [...graph.links, link('P4', node('IfcBuilding', 'condition', 'Name = "x"'))] }, ALL)
    const building = reversed.groups.find((g) => g.ifcClass === 'IfcBuilding')!
    expect(building.nodes[0].node.kind).toBe('class')
  })

  it('stacks boxes without overlap, to the right of the parameters', () => {
    const { groups } = layoutGraph(graph, ALL)
    for (let i = 1; i < groups.length; i++) expect(groups[i].y).toBeGreaterThanOrEqual(groups[i - 1].y + groups[i - 1].height)
    for (const g of groups) expect(g.x).toBeGreaterThan(300)
  })

  it('hides nodes and boxes no shown parameter uses', () => {
    const layout = layoutGraph(graph, ['P1', 'P4'])
    expect(layout.groups.map((g) => g.ifcClass)).toEqual(['IfcSpace'])
    expect(labels(layout.groups[0])).toEqual(['PredefinedType = "B"', '-> Qto_SpaceBaseQuantities.GrossFloorArea'])
    expect(layout.links.every((l) => l.parameter === 'P1')).toBe(true)
    expect(layout.contains).toEqual([])
  })

  it('handles nothing to show', () => {
    expect(layoutGraph(graph, [])).toMatchObject({ params: [], groups: [], links: [] })
  })

  it('is deterministic', () => {
    expect(layoutGraph(graph, ALL)).toEqual(layoutGraph(structuredClone(graph), [...ALL]))
  })
})
