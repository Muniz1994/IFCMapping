// A CodeMirror 6 editor for one query. Linting and completion are answered by the API, so the
// editor knows nothing about the schema or the model itself (design D4).
import {
  autocompletion, closeBrackets, closeBracketsKeymap, completionKeymap, insertCompletionText, startCompletion,
  type Completion, type CompletionContext, type CompletionResult,
} from '@codemirror/autocomplete'
import { defaultKeymap, history, historyKeymap } from '@codemirror/commands'
import { bracketMatching, syntaxHighlighting } from '@codemirror/language'
import { forceLinting, linter, lintKeymap, type Diagnostic as CmDiagnostic } from '@codemirror/lint'
import { Compartment, EditorState } from '@codemirror/state'
import { drawSelection, EditorView, keymap, placeholder as placeholderExt } from '@codemirror/view'
import { useEffect, useLayoutEffect, useRef } from 'react'
import type { CompletionOption, CompletionOut, Diagnostic } from '@/api/client'
import { cn } from '@/lib/utils'
import { editorTheme, highlight, ifcquery, OPENS_COMPLETION, VALID_FOR, WORD_BEFORE } from './language'

export interface QueryEditorProps {
  value: string
  placeholder?: string
  readOnly?: boolean
  dark: boolean
  /** Changes to this number re-run the lint (the model or schema changed). */
  relintToken?: number
  className?: string
  check: (text: string, signal: AbortSignal) => Promise<Diagnostic[]>
  complete: (text: string, pos: number, signal: AbortSignal) => Promise<CompletionOut | null>
  /** The text after typing pauses (300 ms), on blur, or on Ctrl+Enter. */
  onChange: (text: string) => void
  onDiagnostics?: (diagnostics: Diagnostic[], text: string) => void
  onRun?: () => void
}

function toCompletion(option: CompletionOption): Completion {
  const completion: Completion = {
    label: option.label,
    type: option.type,
    detail: option.detail || undefined,
    info: option.info || undefined,
    boost: option.boost || undefined,
  }
  if (option.retrigger) {
    completion.apply = (view, c, from, to) => {
      view.dispatch(insertCompletionText(view.state, c.label, from, to))
      setTimeout(() => startCompletion(view), 0)
    }
  }
  return completion
}

export function QueryEditor(props: QueryEditorProps) {
  const host = useRef<HTMLDivElement>(null)
  const view = useRef<EditorView | null>(null)
  const latest = useRef(props)  // the newest callbacks, for CodeMirror's long-lived handlers
  useLayoutEffect(() => {
    latest.current = props
  })
  const sent = useRef(props.value)
  const compartments = useRef({ readOnly: new Compartment(), dark: new Compartment() })

  useEffect(() => {
    let changeTimer: ReturnType<typeof setTimeout> | undefined
    let lintRequest: AbortController | null = null

    const emitChange = () => {
      clearTimeout(changeTimer)
      const text = view.current?.state.doc.toString() ?? ''
      if (text === sent.current) return
      sent.current = text
      latest.current.onChange(text)
    }

    const completionSource = async (context: CompletionContext): Promise<CompletionResult | null> => {
      const word = context.matchBefore(WORD_BEFORE)
      if (!context.explicit && !word) {
        const before = context.state.sliceDoc(Math.max(0, context.pos - 8), context.pos)
        if (!OPENS_COMPLETION.test(before)) return null
      }
      const request = new AbortController()
      context.addEventListener('abort', () => request.abort())
      const text = context.state.doc.toString()
      try {
        const result = await latest.current.complete(text, context.pos, request.signal)
        if (!result || context.aborted) return null
        return { from: result.from, options: result.options.map(toCompletion), validFor: VALID_FOR }
      } catch {
        return null
      }
    }

    const lintSource = async (editor: EditorView): Promise<CmDiagnostic[]> => {
      lintRequest?.abort()
      const request = new AbortController()
      lintRequest = request
      const text = editor.state.doc.toString()
      let diagnostics: Diagnostic[]
      try {
        diagnostics = await latest.current.check(text, request.signal)
      } catch {
        return []
      }
      if (editor.state.doc.toString() !== text) return [] // outdated; the next run replaces it
      latest.current.onDiagnostics?.(diagnostics, text)
      const length = text.length
      return diagnostics.map((d) => ({
        from: Math.min(d.from, length),
        to: Math.min(Math.max(d.to, d.from), length),
        severity: d.severity,
        message: d.message,
      }))
    }

    const { readOnly, dark } = compartments.current
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          history(),
          drawSelection(),
          bracketMatching(),
          closeBrackets(),
          EditorView.lineWrapping,
          placeholderExt(latest.current.placeholder ?? ''),
          ifcquery,
          syntaxHighlighting(highlight),
          editorTheme,
          dark.of(EditorView.darkTheme.of(latest.current.dark)),
          autocompletion({ override: [completionSource], icons: false, activateOnTypingDelay: 60 }),
          linter(lintSource, { delay: 250 }),
          readOnly.of(EditorState.readOnly.of(!!latest.current.readOnly)),
          keymap.of([
            { key: 'Mod-Enter', run: () => { emitChange(); latest.current.onRun?.(); return true } },
            ...closeBracketsKeymap,
            ...completionKeymap,
            ...defaultKeymap,
            ...historyKeymap,
            ...lintKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            if (update.docChanged) {
              clearTimeout(changeTimer)
              changeTimer = setTimeout(emitChange, 300)
            }
            if (update.focusChanged && !update.view.hasFocus) emitChange()
          }),
        ],
      }),
    })
    view.current = editor
    return () => {
      clearTimeout(changeTimer)
      lintRequest?.abort()
      emitChange() // keep an edit made just before unmounting
      editor.destroy()
      view.current = null
    }
  }, [])

  // Text set from elsewhere (accepted proposal, opened file). Ignore echoes of what we sent.
  useEffect(() => {
    const editor = view.current
    if (!editor) return
    const current = editor.state.doc.toString()
    if (props.value === current || (props.value === sent.current && editor.hasFocus)) return
    sent.current = props.value
    editor.dispatch({ changes: { from: 0, to: current.length, insert: props.value } })
  }, [props.value])

  useEffect(() => {
    view.current?.dispatch({ effects: compartments.current.dark.reconfigure(EditorView.darkTheme.of(props.dark)) })
  }, [props.dark])

  useEffect(() => {
    view.current?.dispatch({
      effects: compartments.current.readOnly.reconfigure(EditorState.readOnly.of(!!props.readOnly)),
    })
  }, [props.readOnly])

  useEffect(() => {
    if (props.relintToken && view.current) forceLinting(view.current)
  }, [props.relintToken])

  return <div ref={host} className={cn('min-w-0', props.className)} />
}
