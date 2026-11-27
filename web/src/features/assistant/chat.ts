// The conversation: the server's log (GET /api/chat) in the query cache, extended live while a
// reply streams; and resolving proposals.
import { useQuery, type QueryClient } from '@tanstack/react-query'
import { api, call, clientId, type ChatEvent, type ChatOut, type Proposal, type State } from '@/api/client'
import { evaluateParameter, STATE_KEY } from '@/state/mapping'

export const CHAT_KEY = ['chat'] as const
const fetchChat = () => call(api.GET('/api/chat'))

export function useChat() {
  return useQuery({ queryKey: CHAT_KEY, queryFn: fetchChat })
}

/** Pending proposals for one parameter. */
export function useProposalsFor(paramId: string): Proposal[] {
  return useQuery({
    queryKey: CHAT_KEY,
    queryFn: fetchChat,
    select: (chat) => Object.values(chat.proposals).filter((p) => p.state === 'pending' && p.param_id === paramId),
  }).data ?? []
}

/** Add a streamed event to the cached log, joining consecutive text like the server does. */
export function appendEvent(qc: QueryClient, event: ChatEvent, proposal?: Proposal): void {
  qc.setQueryData<ChatOut>(CHAT_KEY, (chat) => {
    if (!chat) return chat
    const events = [...chat.events]
    const last = events[events.length - 1]
    if (event.type === 'text' && last?.type === 'text') events[events.length - 1] = { ...last, text: last.text + event.text }
    else events.push(event)
    return {
      ...chat,
      events,
      busy: event.type !== 'done',
      usage: event.type === 'done' ? event.usage : chat.usage,
      proposals: proposal ? { ...chat.proposals, [proposal.pid]: proposal } : chat.proposals,
    }
  })
}

/** Accept (set the parameter's query) or reject a proposal. */
export async function resolveProposal(qc: QueryClient, proposal: Proposal, accepted: boolean): Promise<void> {
  const resolved = await call(api.POST('/api/proposals/{pid}/resolve', {
    params: { path: { pid: proposal.pid } },
    body: { accepted },
  }))
  qc.setQueryData<ChatOut>(CHAT_KEY, (chat) => chat && { ...chat, proposals: { ...chat.proposals, [proposal.pid]: resolved.proposal } })
  if (accepted) {
    qc.setQueryData<State>(STATE_KEY, (s) => s && {
      ...s,
      version: resolved.version,
      dirty: resolved.dirty,
      changed_by: clientId,
      parameters: s.parameters.map((p) => (p.id === proposal.param_id ? { ...p, query: proposal.query } : p)),
    })
    void evaluateParameter(qc, proposal.param_id, proposal.query)
  }
}
