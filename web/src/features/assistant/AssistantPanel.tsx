import { useQueryClient } from '@tanstack/react-query'
import { CircleAlertIcon, LoaderIcon, RotateCcwIcon, SendHorizontalIcon, SparklesIcon, SquareIcon, WrenchIcon } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { api, call, type ChatEvent, type ChatOut, type Proposal } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { Markdown } from '@/features/header/Markdown'
import { cn } from '@/lib/utils'
import { useUi } from '@/state/ui'
import { appendEvent, CHAT_KEY, useChat } from './chat'
import { ProposalCard } from './ProposalCard'
import { streamChat } from './sse'

type Turn = { user: string; blocks: ChatEvent[] }

/** Group the event log into turns: a user message and the reply's blocks. */
function turnsOf(events: ChatEvent[]): Turn[] {
  const turns: Turn[] = []
  for (const event of events) {
    if (event.type === 'user') turns.push({ user: event.text, blocks: [] })
    else if (event.type !== 'done') turns[turns.length - 1]?.blocks.push(event)
  }
  return turns
}

function Intro() {
  return (
    <div className="px-1 py-2 text-xs text-muted-foreground">
      <p>I can read the mapping and the model, and propose queries. Try:</p>
      <ul className="mt-1.5 list-disc space-y-0.5 pl-4 italic">
        <li>Which parameters can the model fill?</li>
        <li>Write the query for AISU006</li>
        <li>Why does AISU003 return no value?</li>
      </ul>
    </div>
  )
}

function Block({ block, proposals }: { block: ChatEvent; proposals: Record<string, Proposal> }) {
  switch (block.type) {
    case 'text':
      return <Markdown className="[overflow-wrap:anywhere]">{block.text}</Markdown>
    case 'tool': {
      const line = (
        <div className={cn('flex items-center gap-1.5 text-xs', block.is_error ? 'text-danger' : 'text-muted-foreground')}>
          {block.is_error ? <CircleAlertIcon className="size-3.5 shrink-0" /> : <WrenchIcon className="size-3.5 shrink-0" />}
          <span className="truncate">{block.args ? `${block.label}: ${block.args}` : block.label}</span>
        </div>
      )
      if (!block.is_error) return line
      return (
        <Tooltip>
          <TooltipTrigger asChild><div tabIndex={0}>{line}</div></TooltipTrigger>
          <TooltipContent className="max-w-sm whitespace-pre-wrap">{block.detail}</TooltipContent>
        </Tooltip>
      )
    }
    case 'proposal':
      return <ProposalCard proposal={proposals[block.pid] ?? block.proposal} where="chat" />
    case 'error':
      return <p className="text-sm text-danger">{block.message}</p>
    case 'stopped':
      return <p className="text-xs text-muted-foreground italic">Stopped.</p>
    default:
      return null
  }
}

export function AssistantPanel() {
  const qc = useQueryClient()
  const chat = useChat()
  const draft = useUi((s) => s.chatDraft)
  const [text, setText] = useState('')
  const [streaming, setStreaming] = useState(false)
  const abort = useRef<AbortController | null>(null)
  const input = useRef<HTMLTextAreaElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const events = chat.data?.events ?? []
  const lastEvent = events[events.length - 1]
  const busy = streaming || !!chat.data?.busy

  // "Ask the assistant" on a parameter: pre-fill (here) and focus (below); don't send. Starting from 0
  // applies a draft requested before this panel first rendered, too.
  const [draftSeen, setDraftSeen] = useState(0)
  if (draft.token !== draftSeen) {
    setDraftSeen(draft.token)
    setText(draft.text)
  }
  useEffect(() => {
    if (!draft.token) return
    const frame = requestAnimationFrame(() => {
      input.current?.focus()
      input.current?.setSelectionRange(draft.text.length, draft.text.length)
    })
    return () => cancelAnimationFrame(frame)
  }, [draft])

  useLayoutEffect(() => {  // keep the latest text in view
    const el = scroller.current
    if (el) el.scrollTop = el.scrollHeight
  }, [events.length, lastEvent])

  async function send() {
    const message = text.trim()
    if (!message || busy) return
    setText('')
    setStreaming(true)
    const controller = new AbortController()
    abort.current = controller
    try {
      await streamChat(message, controller.signal, (event) =>
        appendEvent(qc, event, event.type === 'proposal' ? event.proposal : undefined))
    } catch (err) {
      if (!controller.signal.aborted) toast.error((err as Error).message)
    } finally {
      setStreaming(false)
      abort.current = null
      // The server's log is the record (a stopped reply ends there with "Stopped").
      setTimeout(() => qc.invalidateQueries({ queryKey: CHAT_KEY }), controller.signal.aborted ? 300 : 0)
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault()
      void send()
    }
  }

  async function newConversation() {
    try {
      qc.setQueryData<ChatOut>(CHAT_KEY, await call(api.POST('/api/chat/reset')))
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  const turns = turnsOf(events)
  const proposals = chat.data?.proposals ?? {}
  return (
    <aside className="flex h-full flex-col gap-2 border-l bg-sidebar p-3 text-sidebar-foreground" aria-label="Assistant">
      <div className="flex items-center gap-2">
        <SparklesIcon className="size-4 text-primary" />
        <h2 className="grow text-sm font-semibold">Assistant</h2>
        <Tooltip>
          <TooltipTrigger asChild>
            <Button variant="ghost" size="icon-sm" onClick={newConversation} disabled={busy} aria-label="New conversation">
              <RotateCcwIcon />
            </Button>
          </TooltipTrigger>
          <TooltipContent>New conversation</TooltipContent>
        </Tooltip>
      </div>

      <div ref={scroller} className="flex min-h-0 grow flex-col gap-3 overflow-y-auto rounded-xl border bg-background p-2.5">
        {turns.length === 0 && <Intro />}
        {turns.map((turn, i) => (
          <div key={i} className="flex flex-col gap-2">
            <div className="ml-6 self-end rounded-xl rounded-br-sm bg-primary px-3 py-2 text-sm whitespace-pre-wrap text-primary-foreground [overflow-wrap:anywhere]">
              {turn.user}
            </div>
            <div className="flex flex-col gap-1.5 rounded-xl rounded-bl-sm border bg-card px-3 py-2 text-card-foreground">
              {turn.blocks.map((block, j) => <Block key={j} block={block} proposals={proposals} />)}
              {busy && i === turns.length - 1 && <LoaderIcon className="size-4 animate-spin text-muted-foreground" aria-label="Working" />}
            </div>
          </div>
        ))}
      </div>

      <div className="flex items-end gap-1.5">
        <Textarea
          ref={input}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          placeholder="Ask about the mapping… (Enter to send, Shift+Enter for a new line)"
          rows={2}
          className="max-h-48 min-h-0 resize-none bg-background text-sm"
          aria-label="Message to the assistant"
        />
        {streaming ? (
          <Button size="icon" variant="outline" onClick={() => abort.current?.abort()} aria-label="Stop">
            <SquareIcon className="fill-current" />
          </Button>
        ) : (
          <Button size="icon" onClick={send} disabled={busy || !text.trim()} aria-label="Send">
            <SendHorizontalIcon />
          </Button>
        )}
      </div>
      <p className="truncate text-xs text-muted-foreground" title="Model and tokens used in this conversation">
        {chat.data ? `${chat.data.model} · ${chat.data.usage}` : ''}
      </p>
    </aside>
  )
}
