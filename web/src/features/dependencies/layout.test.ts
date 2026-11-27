import { describe, expect, it } from 'vitest'
import type { DependencyGraph, DependencyNode } from '@/api/client'
import { layoutGraph } from './layout'
import { highlight } from './selection'

type Extra = Partial<Pick<DependencyNode, 'section' | 'short_label' | 'set_standard' | 'categories'>>
const node = (ifc_class: string, kind: DependencyNode['kind'], label: string, extra: Extra = {}): DependencyNode => ({
  id: `${ifc_class}|${kind}|${label}`, ifc_class, kind, label,
  section: kind === 'class' ? 'class' : 'type', short_label: label, set_standard: null,
  categories: kind === 'class' ? [] : ['type'], ...extra,
})

const A = node('IfcSpace', 'condition', 'PredefinedType = "A"')
const B = node('IfcSpace', 'condition', 'PredefinedType = "B"')
const AREA = node('IfcSpace', 'value', '-> Qto_SpaceBaseQuantities.GrossFloorArea', {
  section: 'set:Qto_SpaceBaseQuantities', short_label: '-> GrossFloorArea', set_standard: true, categories: ['quantity'] })
const USO = node('IfcSpace', 'condition', 'PTMU_Licenciamento.Uso = "X"', {
  section: 'set:PTMU_Licenciamento', short_label: 'Uso = "X"', set_standard: false, categories: ['property'] })
const BUILDING = node('IfcBuilding', 'class', 'IfcBuilding')
const ELEV = node('IfcBuildingStorey', 'condition', 'Elevation >= 0', { section: 'attribute', categories: ['attribute'] })

const link = (parameter: string, n: DependencyNode, variables: string[] = []) => ({ parameter, node: n.id, variables })

// P1 uses B, P2 uses the storeys, P3 uses A; everyone but P2 reads the area; P4 uses Uso.
const graph: DependencyGraph = {
  version: 1,
  parameters: ['P1', 'P2', 'P3', 'P4'].map((id) => ({ id, error: null })),
  groups: ['IfcSpace', 'IfcBuildingStorey', 'IfcBuilding'],
  nodes: [A, B, AREA, USO, ELEV, BUILDING],
  links: [link('P1', B), link('P1', AREA), link('P2', BUILDING), link('P2', ELEV), link('P3', A), link('P3', AREA),
    link('P4', USO)],
  contains: [{ source: 'IfcBuilding', target: 'IfcBuildingStorey' }],
}
const ALL = ['P1', 'P2', 'P3', 'P4']
const labels = (g: ReturnType<typeof layoutGraph>['groups'][number]) => g.nodes.map((n) => n.label)
const space = (layout: ReturnType<typeof layoutGraph>) => layout.groups.find((g) => g.ifcClass === 'IfcSpace')!

describe('layoutGraph', () => {
  it('puts parameters in one column in mapping order', () => {
    const layout = layoutGraph(graph, ALL)
    expect(layout.params.map((p) => p.id)).toEqual(ALL)
    expect(new Set(layout.params.map((p) => p.x))).toEqual(new Set([0]))
    const ys = layout.params.map((p) => p.y)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
  })

  it('groups rows in sections: Types, then standard sets, then custom sets', () => {
    const box = space(layoutGraph(graph, ALL))
    expect(box.sections.map((s) => [s.title, s.standard])).toEqual(
      [['Types', null], ['Qto_SpaceBaseQuantities', true], ['PTMU_Licenciamento', false]])
    // Within Types, rows follow the mean row of their parameters: B (row 0) before A (row 2).
    expect(labels(box)).toEqual(['PredefinedType = "B"', 'PredefinedType = "A"', '-> GrossFloorArea', 'Uso = "X"'])
    const ys = box.nodes.map((n) => n.y)
    expect([...ys].sort((a, b) => a - b)).toEqual(ys)
    for (const s of box.sections) expect(box.nodes.some((n) => n.y === s.y)).toBe(false)  // headers don't overlap rows
  })

  it('puts a box before the boxes it contains, and the class node first', () => {
    const order = layoutGraph(graph, ALL).groups.map((g) => g.ifcClass)
    expect(order.indexOf('IfcBuilding')).toBeLessThan(order.indexOf('IfcBuildingStorey'))
    const extra = node('IfcBuilding', 'condition', 'Name = "x"', { section: 'attribute', categories: ['attribute'] })
    const more = layoutGraph({ ...graph, nodes: [...graph.nodes, extra], links: [...graph.links, link('P4', extra)] }, ALL)
    const building = more.groups.find((g) => g.ifcClass === 'IfcBuilding')!
    expect(building.nodes[0].node.kind).toBe('class')
    expect(building.sections.map((s) => s.title)).toEqual(['Attributes'])
  })

  it('stacks boxes without overlap, to the right of the parameters', () => {
    const { groups } = layoutGraph(graph, ALL)
    for (let i = 1; i < groups.length; i++) expect(groups[i].y).toBeGreaterThanOrEqual(groups[i - 1].y + groups[i - 1].height)
    for (const g of groups) expect(g.x).toBeGreaterThan(300)
  })

  it('hides nodes and boxes no shown parameter uses', () => {
    const layout = layoutGraph(graph, ['P1', 'P4'])
    expect(layout.groups.map((g) => g.ifcClass)).toEqual(['IfcSpace'])
    expect(labels(layout.groups[0])).toEqual(['PredefinedType = "B"', '-> GrossFloorArea', 'Uso = "X"'])
    expect(layout.contains).toEqual([])
  })

  it('hides nodes whose categories are all hidden, and keeps every parameter', () => {
    const layout = layoutGraph(graph, ALL, ['type', 'property'])
    expect(layout.params.map((p) => p.id)).toEqual(ALL)
    expect(labels(space(layout))).toEqual(['-> GrossFloorArea'])
    expect(layout.links.some((l) => l.node === A.id || l.node === USO.id)).toBe(false)
    expect(layout.groups.find((g) => g.ifcClass === 'IfcBuilding')!.nodes[0].node.kind).toBe('class')  // class nodes stay
  })

  it('handles nothing to show', () => {
    expect(layoutGraph(graph, [])).toMatchObject({ params: [], groups: [], links: [] })
  })

  it('is deterministic', () => {
    expect(layoutGraph(graph, ALL)).toEqual(layoutGraph(structuredClone(graph), [...ALL]))
  })
})

describe('highlight', () => {
  const { links } = layoutGraph(graph, ALL)

  it('highlights a parameter, its links and their nodes', () => {
    const h = highlight({ params: ['P1'], nodes: [] }, links, ALL)!
    expect([...h.ids].sort()).toEqual([AREA.id, B.id, 'P1'].sort())
    expect(h.links.size).toBe(2)
  })

  it('highlights a node and every parameter using it', () => {
    const h = highlight({ params: [], nodes: [AREA.id] }, links, ALL)!
    expect([...h.ids].sort()).toEqual([AREA.id, 'P1', 'P3'].sort())
  })

  it('highlights several nodes at once (show in graph)', () => {
    const h = highlight({ params: [], nodes: [A.id, B.id] }, links, ALL)!
    expect([...h.ids].sort()).toEqual([A.id, B.id, 'P1', 'P3'].sort())
  })

  it('is empty when nothing selected is shown', () => {
    expect(highlight(null, links, ALL)).toBeNull()
    expect(highlight({ params: ['P9'], nodes: ['nope'] }, links, ALL)).toBeNull()
  })
})
