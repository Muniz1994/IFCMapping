import { useQueryClient } from '@tanstack/react-query'
import { CheckIcon, EyeIcon, SparklesIcon, XIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import type { Proposal } from '@/api/client'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { HighlightedQuery } from '@/features/editor/HighlightedQuery'
import { cn } from '@/lib/utils'
import { useUi } from '@/state/ui'
import { resolveProposal } from './chat'

interface ProposalCardProps {
  proposal: Proposal
  /** In the conversation: shows the parameter id and a Show button; on a parameter: the explanation. */
  where: 'chat' | 'parameter'
}

/** A query the assistant proposes, with Accept / Reject (and Show, in the conversation). */
export function ProposalCard({ proposal, where }: ProposalCardProps) {
  const qc = useQueryClient()
  const revealParameter = useUi((s) => s.revealParameter)
  const [busy, setBusy] = useState(false)

  async function resolve(accepted: boolean) {
    setBusy(true)
    try {
      await resolveProposal(qc, proposal, accepted)
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className={cn('flex flex-col gap-1.5 rounded-lg border border-primary/35 bg-primary/5 p-2.5', where === 'chat' && 'my-1')}>
      <div className="flex min-w-0 items-center gap-2 text-xs">
        {where === 'chat'
          ? <Badge variant="outline" className="font-mono text-primary">{proposal.param_id}</Badge>
          : <><SparklesIcon className="size-3.5 text-primary" /><span className="font-medium">Assistant proposes</span></>}
        {proposal.preview && <span className="truncate font-mono text-value">→ {proposal.preview}</span>}
      </div>
      {where === 'parameter' && proposal.explanation && <p className="text-xs text-muted-foreground">{proposal.explanation}</p>}
      <HighlightedQuery query={proposal.query} />
      {proposal.state === 'pending' ? (
        <div className="flex gap-1.5">
          <Button size="xs" onClick={() => resolve(true)} disabled={busy}><CheckIcon />Accept</Button>
          <Button size="xs" variant="ghost" onClick={() => resolve(false)} disabled={busy}><XIcon />Reject</Button>
          {where === 'chat' && (
            <Button size="xs" variant="ghost" onClick={() => revealParameter(proposal.param_id)}><EyeIcon />Show</Button>
          )}
        </div>
      ) : (
        <span className={cn('text-xs', proposal.state === 'accepted' ? 'text-success' : 'text-muted-foreground')}>
          {proposal.state === 'accepted' ? 'Accepted' : 'Rejected'}
        </span>
      )}
    </div>
  )
}
