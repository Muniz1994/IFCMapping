// A small XML tokenizer for the read-only previews (filled form, IDS). Colours come from the
// theme's --syntax-* tokens, like the query editor.
export type XmlToken = { text: string; kind: 'tag' | 'attr' | 'value' | 'punct' | 'comment' | 'text' }

// comment | declaration | "<" or "</" + name | attr="value" | ">" or "/>" | whitespace | text
const TOKEN = /(<!--[\s\S]*?-->)|(<\?[\s\S]*?\?>)|(<\/?)([\w:.-]+)|([\w:.-]+)(=)("[^"]*"|'[^']*')|(\/?>)|(\s+)|([^<\s][^<]*)/g

export function tokenizeXml(xml: string): XmlToken[] {
  const tokens: XmlToken[] = []
  let inTag = false
  for (const m of xml.matchAll(TOKEN)) {
    const [, comment, decl, open, name, attr, eq, value, close, space] = m
    if (comment || decl) tokens.push({ text: comment ?? decl, kind: 'comment' })
    else if (open) {
      inTag = true
      tokens.push({ text: open, kind: 'punct' }, { text: name, kind: 'tag' })
    } else if (attr && inTag) tokens.push({ text: attr, kind: 'attr' }, { text: eq, kind: 'punct' }, { text: value, kind: 'value' })
    else if (close) {
      inTag = false
      tokens.push({ text: close, kind: 'punct' })
    } else tokens.push({ text: m[0], kind: inTag && space ? 'punct' : 'text' })
  }
  return tokens
}

export const XML_COLORS: Record<XmlToken['kind'], string | undefined> = {
  tag: 'var(--syntax-type)',
  attr: 'var(--syntax-property)',
  value: 'var(--syntax-string)',
  punct: 'var(--syntax-comment)',
  comment: 'var(--syntax-comment)',
  text: undefined,
}
