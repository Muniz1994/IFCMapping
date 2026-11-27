import { describe, expect, it } from 'vitest'
import { tokenizeXml } from './xml'

describe('tokenizeXml', () => {
  it('splits tags, attributes, values and text', () => {
    const tokens = tokenizeXml('<?xml version="1.0"?>\n<v nome="AISU001">200.5</v>')
    expect(tokens.map((t) => [t.text, t.kind])).toEqual([
      ['<?xml version="1.0"?>', 'comment'],
      ['\n', 'text'],
      ['<', 'punct'], ['v', 'tag'], [' ', 'punct'], ['nome', 'attr'], ['=', 'punct'], ['"AISU001"', 'value'], ['>', 'punct'],
      ['200.5', 'text'],
      ['</', 'punct'], ['v', 'tag'], ['>', 'punct'],
    ])
  })

  it('keeps every character', () => {
    const xml = '<ids:ids xmlns:ids="http://x"><!-- c --><a b=\'1\'/>text &amp; more</ids:ids>\n'
    expect(tokenizeXml(xml).map((t) => t.text).join('')).toBe(xml)
  })
})
