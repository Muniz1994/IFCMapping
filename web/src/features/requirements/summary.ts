// The inventory as the Information requirements tab shows it: only the parameters the filter shows and
// the categories not hidden, with counts. Pure, so it can be tested without the page.
import type { Inventory, InventoryItem, InventoryValue } from '@/api/client'
import type { DataCategory } from '@/state/ui'

export interface ShownValue extends InventoryValue { shown: string[] }

export interface ShownItem {
  item: InventoryItem
  /** Distinct parameters using the item: all of them, and those the filter shows. */
  total: number
  shown: string[]
  roles: ('filter' | 'read')[]
  values: ShownValue[]
}

export interface ShownSet { name: string, standard: boolean, items: ShownItem[] }

export interface ShownClass {
  ifcClass: string
  total: number
  shown: string[]
  contains: string[]
  types: ShownItem[]
  attributes: ShownItem[]
  propertySets: ShownSet[]
  quantitySets: ShownSet[]
}

export interface Summary {
  classes: number
  types: { standard: number, userDefined: number }
  attributes: number
  propertySets: { standard: number, custom: number, properties: number }
  quantitySets: { sets: number, quantities: number }
}

const unique = <T,>(values: T[]) => [...new Set(values)]

function showItem(item: InventoryItem, shown: Set<string>): ShownItem | null {
  const params = unique(item.usages.map((u) => u.parameter))
  const visible = params.filter((p) => shown.has(p))
  if (!visible.length) return null
  return {
    item, total: params.length, shown: visible,
    roles: unique(item.usages.filter((u) => shown.has(u.parameter)).map((u) => u.role)).sort() as ShownItem['roles'],
    values: item.values.map((v) => ({ ...v, shown: v.parameters.filter((p) => shown.has(p)) })).filter((v) => v.shown.length),
  }
}

function bySet(items: ShownItem[]): ShownSet[] {
  const sets = new Map<string, ShownSet>()
  for (const s of items) {
    const name = s.item.set ?? ''
    if (!sets.has(name)) sets.set(name, { name, standard: !!s.item.set_standard, items: [] })
    sets.get(name)!.items.push(s)
  }
  return [...sets.values()].sort((a, b) => Number(b.standard) - Number(a.standard) || a.name.localeCompare(b.name))
}

/** The inventory for the shown parameters (mapping order kept) without the hidden categories. */
export function shownInventory(inventory: Inventory, shownParams: string[], hidden: readonly DataCategory[]): ShownClass[] {
  const shown = new Set(shownParams)
  return inventory.classes.flatMap((c) => {
    const visible = c.parameters.filter((p) => shown.has(p))
    if (!visible.length) return []
    const items = c.items.filter((i) => !hidden.includes(i.category))
      .map((i) => showItem(i, shown)).filter((i): i is ShownItem => i !== null)
    const of = (category: DataCategory) => items.filter((i) => i.item.category === category)
    return [{
      ifcClass: c.ifc_class, total: c.parameters.length, shown: visible, contains: c.contains,
      types: of('type'), attributes: of('attribute'),
      propertySets: bySet(of('property')), quantitySets: bySet(of('quantity')),
    }]
  })
}

/** Counts for the summary line. Sets and data are counted by name, across classes. */
export function summarise(classes: ShownClass[]): Summary {
  const typeValues = classes.flatMap((c) => c.types.flatMap((t) => t.values.map((v) => ({ key: `${c.ifcClass}|${v.value}`, kind: v.literal_kind }))))
  const typeKinds = new Map(typeValues.map((t) => [t.key, t.kind]))
  const psets = new Map<string, boolean>()
  const props = new Set<string>()
  const qsets = new Set<string>()
  const quantities = new Set<string>()
  for (const c of classes) {
    for (const s of c.propertySets) {
      psets.set(s.name, s.standard)
      for (const i of s.items) props.add(`${s.name}.${i.item.name}`)
    }
    for (const s of c.quantitySets) {
      qsets.add(s.name)
      for (const i of s.items) quantities.add(`${s.name}.${i.item.name}`)
    }
  }
  return {
    classes: classes.length,
    types: {
      standard: [...typeKinds.values()].filter((k) => k === 'enum').length,
      userDefined: [...typeKinds.values()].filter((k) => k === 'string').length,
    },
    attributes: new Set(classes.flatMap((c) => c.attributes.map((a) => `${c.ifcClass}.${a.item.name}`))).size,
    propertySets: {
      standard: [...psets.values()].filter(Boolean).length,
      custom: [...psets.values()].filter((s) => !s).length,
      properties: props.size,
    },
    quantitySets: { sets: qsets.size, quantities: quantities.size },
  }
}

/** How a value is written in the inventory: `= "AREALOTE"`, `not = true`, `>= 0`, `exists`. */
export function valueText(v: InventoryValue): string {
  const text = v.op === null ? 'exists' : `${v.op} ${v.value}`
  return v.negated ? `not ${text}` : text
}

/** A `PredefinedType` value without quotes: `AREALOTE`, `GFA`. */
export function typeName(v: InventoryValue): string {
  return (v.value ?? '').replace(/^"(.*)"$/, '$1')
}

/** The graph node label inside a usage's node id (`<class>|<kind>|<label>`). */
export function nodeLabel(nodeId: string): string {
  return nodeId.split('|').slice(2).join('|')
}
