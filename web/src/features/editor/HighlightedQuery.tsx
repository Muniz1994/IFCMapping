// A read-only, highlighted query (proposals), using the editor's tokenizer and colours.
import { StringStream } from '@codemirror/language'
import { useMemo } from 'react'
import { cn } from '@/lib/utils'
import { ifcqueryParser } from './language'

const COLORS: Record<string, string> = {
  typeName: 'var(--syntax-type)',
  keyword: 'var(--syntax-keyword)',
  'variableName.function': 'var(--syntax-function)',
  string: 'var(--syntax-string)',
  number: 'var(--syntax-number)',
  atom: 'var(--syntax-atom)',
  namespace: 'var(--syntax-namespace)',
  propertyName: 'var(--syntax-property)',
  operator: 'var(--syntax-operator)',
  variableName: 'var(--syntax-variable)',
  comment: 'var(--syntax-comment)',
}

function tokenize(query: string): [string, string | null][] {
  const out: [string, string | null][] = []
  const state = ifcqueryParser.startState?.(2) ?? null
  query.split('\n').forEach((line, i) => {
    if (i > 0) out.push(['\n', null])
    const stream = new StringStream(line, 4, 2)
    while (!stream.eol()) {
      stream.start = stream.pos
      const kind = ifcqueryParser.token(stream, state)
      out.push([stream.current(), kind])
    }
  })
  return out
}

export function HighlightedQuery({ query, className }: { query: string; className?: string }) {
  const tokens = useMemo(() => tokenize(query), [query])
  return (
    <pre className={cn('overflow-x-auto rounded-md border bg-card px-2.5 py-1.5 font-mono text-xs whitespace-pre-wrap break-words', className)}>
      {tokens.map(([text, kind], i) => <span key={i} style={{ color: kind ? COLORS[kind] : undefined }}>{text}</span>)}
    </pre>
  )
}
