import { describe, expect, it } from 'vitest'
import type { Inventory } from '@/api/client'
import shipped from './fixtures/shipped-inventory.json'
import { nodeLabel, shownInventory, summarise, typeName, valueText } from './summary'

// The inventory of the mapping shipped with the app (mapping.json), as GET /api/inventory returned it.
const inventory = shipped as Inventory
const allParams = [...new Set(inventory.classes.flatMap((c) => c.parameters))]
const item = (classes: ReturnType<typeof shownInventory>, cls: string, name: string) => {
  const c = classes.find((k) => k.ifcClass === cls)!
  return [...c.types, ...c.attributes, ...c.propertySets.flatMap((s) => s.items), ...c.quantitySets.flatMap((s) => s.items)]
    .find((i) => i.item.name === name)!
}

describe('the shipped mapping', () => {
  const classes = shownInventory(inventory, allParams, [])

  it('summarises its information requirements', () => {
    expect(summarise(classes)).toEqual({
      classes: 3,
      types: { standard: 2, userDefined: 12 },
      attributes: 1,
      propertySets: { standard: 1, custom: 1, properties: 8 },
      quantitySets: { sets: 1, quantities: 2 },
    })
  })

  it('lists sets with standard ones first and items by category', () => {
    const space = classes.find((c) => c.ifcClass === 'IfcSpace')!
    expect(space.quantitySets.map((s) => [s.name, s.standard])).toEqual([['Qto_SpaceBaseQuantities', true]])
    expect(space.propertySets.map((s) => [s.name, s.standard])).toEqual([['PTMU_Licenciamento', false]])
    const building = classes.find((c) => c.ifcClass === 'IfcBuilding')!
    expect(building.propertySets.map((s) => s.name)).toEqual(['Pset_BuildingCommon', 'PTMU_Licenciamento'])
    expect(building.contains).toEqual(['IfcBuildingStorey'])
  })

  it('counts parameters and roles per item', () => {
    const area = item(classes, 'IfcSpace', 'GrossFloorArea')
    expect([area.total, area.shown.length, area.roles]).toEqual([27, 27, ['read']])
    expect(area.item.unit).toBe('m²')
  })

  it('keeps the value domain of a property, in lists included', () => {
    const uso = item(classes, 'IfcSpace', 'Uso')
    expect(uso.values.length).toBe(10)
    expect(uso.values.map(valueText)).toContain('= "HABITACAO"')
    const elevation = item(classes, 'IfcBuildingStorey', 'Elevation')
    expect(elevation.values.map(valueText)).toEqual(['>= 0', '< 0'])
    const demolicao = item(classes, 'IfcBuilding', 'Demolicao')
    expect(demolicao.values.map(valueText).sort()).toEqual(['= true', 'not = true'])
  })
})

describe('filters', () => {
  it('counts only the parameters the filter shows, and keeps the totals', () => {
    const shown = allParams.filter((p) => p.includes('AISU03'))
    const classes = shownInventory(inventory, shown, [])
    expect(classes.map((c) => c.ifcClass)).toEqual(['IfcSpace'])
    const area = item(classes, 'IfcSpace', 'GrossFloorArea')
    expect([area.shown.length, area.total]).toEqual([5, 27])
    expect(summarise(classes).classes).toBe(1)
  })

  it('hides categories', () => {
    const classes = shownInventory(inventory, allParams, ['type', 'attribute', 'property'])
    const s = summarise(classes)
    expect(s).toMatchObject({ types: { standard: 0, userDefined: 0 }, attributes: 0, propertySets: { properties: 0 } })
    expect(s.quantitySets).toEqual({ sets: 1, quantities: 2 })
    // Classes stay listed even when all their data is hidden.
    expect(classes.map((c) => c.ifcClass).sort()).toEqual(['IfcBuilding', 'IfcBuildingStorey', 'IfcSpace'])
  })
})

describe('text helpers', () => {
  it('writes values, type names and node labels', () => {
    const v = { op: '=', value: '"AREALOTE"', literal_kind: 'string' as const, negated: false, parameters: [] }
    expect(valueText(v)).toBe('= "AREALOTE"')
    expect(typeName(v)).toBe('AREALOTE')
    expect(valueText({ ...v, op: null, value: null, literal_kind: null })).toBe('exists')
    expect(nodeLabel('IfcSpace|condition|PredefinedType = "A|B"')).toBe('PredefinedType = "A|B"')
  })
})
