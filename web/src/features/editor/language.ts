// The IFCQuery language for CodeMirror: tokens, highlighting and the editor's look. Every colour
// is a theme variable (--syntax-*, --card, ...), so the editor follows the theme and mode.
import { HighlightStyle, StreamLanguage, type StreamParser } from '@codemirror/language'
import { EditorView } from '@codemirror/view'
import { tags } from '@lezer/highlight'

const KEYWORDS = new Set(['let', 'and', 'or', 'not', 'in', 'exists', 'true', 'false'])
const FUNCTIONS = new Set(['count', 'sum', 'avg', 'min', 'max', 'first'])

export const ifcqueryParser: StreamParser<unknown> = {
  name: 'ifcquery',
  token(stream) {
    if (stream.eatSpace()) return null
    const prev = stream.pos > 0 ? stream.string[stream.pos - 1] : ''
    if (stream.match('//')) {
      stream.skipToEnd()
      return 'comment'
    }
    if (stream.match(/^"(?:[^"\\]|\\.)*"?/)) {
      if (stream.peek() === '.') return 'namespace'
      return prev === '.' ? 'propertyName' : 'string'
    }
    if (stream.match(/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/)) return 'number'
    if (stream.match(/^(?:->|~=|!=|<=|>=|[=<>+\-*/])/)) return 'operator'
    if (stream.match(/^[\p{L}_][\p{L}\p{N}_]*/u)) {
      const word = stream.current()
      const lower = word.toLowerCase()
      if (lower.startsWith('ifc')) return 'typeName'
      if (KEYWORDS.has(lower)) return 'keyword'
      if (FUNCTIONS.has(lower)) return 'variableName.function'
      if (stream.peek() === '.') return 'namespace'
      if (prev === '.') return 'propertyName'
      if (/^[A-Z][A-Z0-9_]+$/.test(word)) return 'atom'
      return 'variableName'
    }
    stream.next()
    return null
  },
  languageData: { commentTokens: { line: '//' } },
}

export const ifcquery = StreamLanguage.define(ifcqueryParser)

export const highlight = HighlightStyle.define([
  { tag: tags.typeName, color: 'var(--syntax-type)', fontWeight: '500' },
  { tag: tags.keyword, color: 'var(--syntax-keyword)' },
  { tag: tags.function(tags.variableName), color: 'var(--syntax-function)' },
  { tag: tags.string, color: 'var(--syntax-string)' },
  { tag: tags.number, color: 'var(--syntax-number)' },
  { tag: tags.atom, color: 'var(--syntax-atom)' },
  { tag: tags.namespace, color: 'var(--syntax-namespace)' },
  { tag: tags.propertyName, color: 'var(--syntax-property)' },
  { tag: tags.operator, color: 'var(--syntax-operator)' },
  { tag: tags.variableName, color: 'var(--syntax-variable)' },
  { tag: tags.comment, color: 'var(--syntax-comment)', fontStyle: 'italic' },
])

export const editorTheme = EditorView.theme({
  '&': {
    fontSize: '14px',
    color: 'var(--card-foreground)',
    background: 'var(--card)',
    border: '1px solid var(--input)',
    borderRadius: 'calc(var(--radius) * 0.8)',
    transition: 'border-color 0.15s, box-shadow 0.15s',
  },
  '&.cm-focused': {
    outline: 'none',
    borderColor: 'var(--ring)',
    boxShadow: '0 0 0 3px color-mix(in oklab, var(--ring) 25%, transparent)',
  },
  '.cm-content': {
    fontFamily: 'var(--font-mono)',
    fontVariantLigatures: 'none', // show "->" as typed, not as an arrow
    padding: '8px 0',
    minHeight: '2.6em',
    caretColor: 'var(--primary)',
  },
  '.cm-line': { padding: '0 10px' },
  '.cm-cursor, .cm-dropCursor': { borderLeftColor: 'var(--primary)' },
  '&.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground, .cm-selectionBackground, ::selection': {
    background: 'color-mix(in oklab, var(--primary) 28%, transparent)',
  },
  '.cm-placeholder': { color: 'var(--muted-foreground)' },
  '.cm-matchingBracket, &.cm-focused .cm-matchingBracket': {
    background: 'color-mix(in oklab, var(--syntax-function) 22%, transparent)',
    outline: 'none',
  },
  '.cm-tooltip': {
    background: 'var(--popover)',
    color: 'var(--popover-foreground)',
    border: '1px solid var(--border)',
    borderRadius: 'calc(var(--radius) * 0.8)',
    boxShadow: 'var(--shadow-lg)',
    overflow: 'hidden',
  },
  '.cm-tooltip.cm-tooltip-autocomplete > ul': { fontFamily: 'var(--font-mono)', maxHeight: '18em' },
  '.cm-tooltip-autocomplete ul li[aria-selected]': {
    background: 'var(--accent)',
    color: 'var(--accent-foreground)',
  },
  '.cm-completionMatchedText': { textDecoration: 'none', color: 'var(--syntax-function)', fontWeight: '600' },
  '.cm-completionDetail': { marginLeft: '1em', color: 'var(--muted-foreground)', fontStyle: 'normal' },
  '.cm-completionInfo': { background: 'var(--popover)', color: 'var(--muted-foreground)' },
  '.cm-diagnostic': { padding: '6px 10px', fontFamily: 'var(--font-sans)', fontSize: '13px' },
  '.cm-diagnostic-error': { borderLeftColor: 'var(--danger)' },
  '.cm-diagnostic-warning': { borderLeftColor: 'var(--warning)' },
  '.cm-diagnostic-info': { borderLeftColor: 'var(--primary)' },
  '.cm-lintRange-error': { backgroundImage: 'none', textDecoration: 'underline wavy var(--danger)', textUnderlineOffset: '3px' },
  '.cm-lintRange-warning': { backgroundImage: 'none', textDecoration: 'underline wavy var(--warning)', textUnderlineOffset: '3px' },
  '.cm-lintRange-info': { backgroundImage: 'none', textDecoration: 'underline dotted var(--primary)', textUnderlineOffset: '3px' },
})

/** Words the completion list keeps filtering locally while the user types. A "." or "(" ends the
 *  word, so the next request asks for what follows it. */
export const VALID_FOR = /^(?:"[^"\n]*"?|[\p{L}\p{N}_]*)$/u
/** After these, completion opens without typing a letter first. */
export const OPENS_COMPLETION = /(?:[.[(,=<>]|->|~=|\b(?:and|or|not|in))\s*$/i
/** The word being typed, for deciding whether to ask for completions. */
export const WORD_BEFORE = /(?:"[^"\n]*|[\p{L}\p{N}_]+)$/u
