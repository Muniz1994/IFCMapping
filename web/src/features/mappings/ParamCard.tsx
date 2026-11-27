import { useQueryClient } from '@tanstack/react-query'
import {
  CircleCheckIcon, CircleIcon, CircleXIcon, EllipsisVerticalIcon, PencilIcon, PlayIcon, SparklesIcon, StickyNoteIcon,
  Trash2Icon, TriangleAlertIcon,
} from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { Diagnostic, Parameter, State } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuShortcut, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ParamProposals } from '@/features/assistant/ParamProposals'
import { QueryEditor } from '@/features/editor/QueryEditor'
import { useTheme } from '@/features/theme/ThemeProvider'
import { paramTitle } from '@/lib/params'
import { worst, type ParamStatus } from '@/lib/status'
import { checkQuery, completeQuery } from '@/lib/transfer'
import { cn } from '@/lib/utils'
import { evaluateParameter, patchParameter, STATE_KEY, useHasModel } from '@/state/mapping'
import { useUi } from '@/state/ui'
import { DeleteParameterDialog, ParameterDialog } from './ParameterDialogs'

const STATUS: Record<ParamStatus, { icon: typeof CircleIcon; className: string; tip: string }> = {
  empty: { icon: CircleIcon, className: 'text-muted-foreground', tip: 'No query yet' },
  ok: { icon: CircleCheckIcon, className: 'text-success', tip: 'Valid' },
  warning: { icon: TriangleAlertIcon, className: 'text-warning', tip: 'Has warnings' },
  error: { icon: CircleXIcon, className: 'text-danger', tip: 'Has errors' },
}

const PLACEHOLDER = 'e.g. SUM(IfcSpace -> Qto_SpaceBaseQuantities.GrossFloorArea)   ·   Ctrl+Space for suggestions'

function Value({ param }: { param: Parameter }) {
  const row = useUi((s) => s.values[param.id])
  if (!row) return null
  let text = ''
  let className = 'text-muted-foreground'
  if (row.status === 'ok') {
    text = `= ${row.text}${param.unit ? ` ${param.unit}` : ''}`
    className = 'text-value'
  } else if (row.status === 'error') {
    text = 'error'
    className = 'text-danger'
  } else if (param.query.trim()) {
    text = 'no value'
  }
  if (!text) return null
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <span tabIndex={0} className={cn('shrink-0 font-mono text-sm font-medium', className)}>{text}</span>
      </TooltipTrigger>
      <TooltipContent className="max-w-md whitespace-pre-wrap">{row.message || param.query.trim().slice(0, 200)}</TooltipContent>
    </Tooltip>
  )
}

interface ParamCardProps {
  param: Parameter
  status: ParamStatus
  highlighted: boolean
}

/** One parameter: header, query editor, notes, live value, the assistant's pending proposals. */
export const ParamCard = memo(function ParamCard({ param, status, highlighted }: ParamCardProps) {
  const qc = useQueryClient()
  const { dark } = useTheme()
  const hasModel = useHasModel()
  const relintToken = useUi((s) => s.relintToken)
  const askAssistant = useUi((s) => s.askAssistant)
  const [notesOpen, setNotesOpen] = useState(() => !!param.notes)
  const [editing, setEditing] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const notesRef = useRef<HTMLTextAreaElement>(null)
  const askedRef = useRef(false)
  const { icon: StatusIcon, className: statusClass, tip } = STATUS[status]

  function changed(text: string) {
    if (text === param.query) return
    if (!text.trim()) useUi.getState().setSeverity(param.id, null)
    patchParameter(qc, param.id, { query: text })
      .then(() => evaluateParameter(qc, param.id, text))
      .catch((err) => toast.error(`Could not save the query of ${param.id}: ${(err as Error).message}`))
  }

  function diagnosed(diagnostics: Diagnostic[], text: string) {
    useUi.getState().setSeverity(param.id, text.trim() ? worst(diagnostics.map((d) => d.severity)) : null)
  }

  function runNow() {
    if (!qc.getQueryData<State>(STATE_KEY)?.model) {
      toast.info('Load an IFC model to run queries.')
      return
    }
    const current = qc.getQueryData<State>(STATE_KEY)?.parameters.find((p) => p.id === param.id)
    void evaluateParameter(qc, param.id, current?.query ?? param.query)
  }

  function toggleNotes() {
    setNotesOpen((open) => !open)
    if (!notesOpen) setTimeout(() => notesRef.current?.focus(), 0)
  }

  return (
    <div
      id={`param-${param.id}`}
      className={cn(
        'group/card flex flex-col gap-1.5 rounded-xl border bg-card px-4 py-2.5 text-card-foreground transition-colors',
        'hover:border-ring/50 focus-within:border-ring/50',
        highlighted && 'ring-2 ring-ring/60',
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <StatusIcon className={cn('size-4 shrink-0', statusClass)} aria-label={tip} />
          </TooltipTrigger>
          <TooltipContent>{tip}</TooltipContent>
        </Tooltip>
        <Badge variant="outline" className="shrink-0 font-mono text-primary">{param.id}</Badge>
        <span className="min-w-0 grow truncate text-sm" title={paramTitle(param)}>{paramTitle(param)}</span>
        {hasModel && <Value param={param} />}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={toggleNotes} aria-label="Notes" aria-pressed={notesOpen}
              className={param.notes.trim() ? 'text-primary' : 'text-muted-foreground'}>
              <StickyNoteIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>Notes</TooltipContent>
        </Tooltip>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${param.id}`}><EllipsisVerticalIcon /></Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" onCloseAutoFocus={(e) => {
            // Ask only once the menu is gone: opening a hidden assistant narrows this card, the item
            // slides from under the pointer, and a menu still closing would take the focus back.
            if (askedRef.current) {  // the assistant input takes the focus, not this menu's button
              e.preventDefault()
              askedRef.current = false
              askAssistant(`Help me write the query for ${param.id} (${param.label || param.id}).`)
            }
          }}>
            <DropdownMenuItem onSelect={runNow}><PlayIcon />Run now<DropdownMenuShortcut>Ctrl+Enter</DropdownMenuShortcut></DropdownMenuItem>
            <DropdownMenuItem onSelect={() => {
              askedRef.current = true
            }}>
              <SparklesIcon />Ask the assistant
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => setEditing(true)}><PencilIcon />Edit details…</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(true)}><Trash2Icon />Delete parameter…</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <QueryEditor
        value={param.query}
        placeholder={PLACEHOLDER}
        dark={dark}
        relintToken={relintToken}
        check={checkQuery}
        complete={completeQuery}
        onChange={changed}
        onDiagnostics={diagnosed}
        onRun={runNow}
      />
      {notesOpen && <Notes param={param} textareaRef={notesRef} />}
      <ParamProposals paramId={param.id} />
      <ParameterDialog param={param} open={editing} onOpenChange={setEditing} />
      <DeleteParameterDialog param={param} open={deleting} onOpenChange={setDeleting} />
    </div>
  )
})

/** Notes, stored 400 ms after typing stops. */
function Notes({ param, textareaRef }: { param: Parameter; textareaRef: React.RefObject<HTMLTextAreaElement | null> }) {
  const qc = useQueryClient()
  const [text, setText] = useState(param.notes)
  const [synced, setSynced] = useState(param.notes)
  if (param.notes !== synced) {  // changed elsewhere (edit dialog, opened file)
    setSynced(param.notes)
    setText(param.notes)
  }

  useEffect(() => {
    if (text === param.notes) return
    const timer = setTimeout(() => {
      setSynced(text)
      patchParameter(qc, param.id, { notes: text }).catch((err) => toast.error((err as Error).message))
    }, 400)
    return () => clearTimeout(timer)
  }, [text, param.id, param.notes, qc])

  return (
    <Textarea
      ref={textareaRef}
      value={text}
      onChange={(e) => setText(e.target.value)}
      placeholder="Notes (also read by the assistant)"
      rows={2}
      className="min-h-0 resize-y text-sm"
    />
  )
}
