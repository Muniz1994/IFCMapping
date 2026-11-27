import { useProposalsFor } from './chat'
import { ProposalCard } from './ProposalCard'

/** The assistant's pending proposals for one parameter, shown on its card. */
export function ParamProposals({ paramId }: { paramId: string }) {
  const proposals = useProposalsFor(paramId)
  if (!proposals.length) return null
  return (
    <div className="flex flex-col gap-1.5">
      {proposals.map((p) => <ProposalCard key={p.pid} proposal={p} where="parameter" />)}
    </div>
  )
}
