import { StringStream } from '@codemirror/language'
import { describe, expect, it } from 'vitest'
import { ifcqueryParser, OPENS_COMPLETION, VALID_FOR, WORD_BEFORE } from './language'

/** [text, token kind] for each token of a line. */
function tokens(line: string): [string, string | null][] {
  const stream = new StringStream(line, 4, 2)
  const state = ifcqueryParser.startState?.(2) ?? null
  const out: [string, string | null][] = []
  while (!stream.eol()) {
    stream.start = stream.pos
    const kind = ifcqueryParser.token(stream, state)
    const text = stream.current()
    if (text.trim()) out.push([text, kind])
  }
  return out
}

describe('tokens', () => {
  it('styles each kind in the spec sample query', () => {
    expect(tokens('SUM(IfcSpace -> Qto_SpaceBaseQuantities.GrossFloorArea) // total')).toEqual([
      ['SUM', 'variableName.function'],
      ['(', null],
      ['IfcSpace', 'typeName'],
      ['->', 'operator'],
      ['Qto_SpaceBaseQuantities', 'namespace'],
      ['.', null],
      ['GrossFloorArea', 'propertyName'],
      [')', null],
      ['// total', 'comment'],
    ])
  })

  it('tells strings, enumerations, keywords, numbers and quoted names apart', () => {
    expect(tokens('IfcSpace[PredefinedType = GFA and not exists("Identity Data"."Assembly Code") or P.A >= 10.5]'))
      .toEqual([
        ['IfcSpace', 'typeName'], ['[', null], ['PredefinedType', 'variableName'], ['=', 'operator'], ['GFA', 'atom'],
        ['and', 'keyword'], ['not', 'keyword'], ['exists', 'keyword'], ['(', null],
        ['"Identity Data"', 'namespace'], ['.', null], ['"Assembly Code"', 'propertyName'], [')', null],
        ['or', 'keyword'], ['P', 'namespace'], ['.', null], ['A', 'propertyName'], ['>=', 'operator'],
        ['10.5', 'number'], [']', null],
      ])
    expect(tokens('let a = "Sala 1"')).toEqual([['let', 'keyword'], ['a', 'variableName'], ['=', 'operator'], ['"Sala 1"', 'string']])
  })
})

describe('completion triggers', () => {
  it('opens after path and operator characters without typing a letter', () => {
    for (const before of ['IfcSpace -> ', 'Pset.', 'IfcSpace[', 'SUM(', 'a, ', 'x = ', 'x ~= ', 'a and ', 'not ', 'x in ']) {
      expect(OPENS_COMPLETION.test(before), before).toBe(true)
    }
    for (const before of ['IfcSpace ', 'SUM(x)', '10 ', 'band ']) {
      expect(OPENS_COMPLETION.test(before), before).toBe(false)
    }
  })

  it('keeps filtering while a word or quoted name is typed', () => {
    expect(VALID_FOR.test('GrossFl')).toBe(true)
    expect(VALID_FOR.test('"Identity Da')).toBe(true)
    expect(VALID_FOR.test('Pset.')).toBe(false)
    expect(WORD_BEFORE.exec('IfcSpace -> Qto_Sp')?.[0]).toBe('Qto_Sp')
  })
})
