// The dependency graph's node types: a parameter, a class box, and a condition / value / class row.
import { Handle, Position, type Node, type NodeProps } from '@xyflow/react'
import { SquareArrowOutUpRightIcon } from 'lucide-react'
import { memo } from 'react'
import type { DependencyNode, Parameter } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ParamStatus } from '@/lib/status'
import { STATUS } from '@/lib/statusDisplay'
import { cn } from '@/lib/utils'
import { SECTION_HEADER, type PlacedSection } from './layout'

/** "standard" / "custom" marker of a property or quantity set. */
export function SetBadge({ standard }: { standard: boolean }) {
  return (
    <span className={cn('rounded-sm border px-1 text-[10px] font-medium normal-case tracking-normal',
      standard ? 'border-primary/40 text-primary' : 'border-warning/50 text-warning')}>
      {standard ? 'standard' : 'custom'}
    </span>
  )
}

/** How a node takes part in the current selection. */
export type Emphasis = 'normal' | 'highlighted' | 'dimmed'

const emphasis = (e: Emphasis) => cn('transition-opacity', e === 'dimmed' && 'opacity-25')

export type ParamNodeData = {
  param: Parameter
  status: ParamStatus
  error: string | null
  emphasis: Emphasis
  onOpen: (id: string) => void
}
export type ParamNodeType = Node<ParamNodeData, 'param'>

export const ParamNode = memo(function ParamNode({ data }: NodeProps<ParamNodeType>) {
  const { param, status, error, onOpen } = data
  const { icon: Icon, className, tip } = STATUS[error ? 'error' : status]
  return (
    <div className={cn(
      'flex h-full w-full items-center gap-2 rounded-md border bg-card px-2.5 text-card-foreground shadow-xs',
      data.emphasis === 'highlighted' && 'border-primary ring-2 ring-primary/30', emphasis(data.emphasis),
    )}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Icon className={cn('size-4 shrink-0', className)} aria-label={error ? 'Query error' : tip} />
        </TooltipTrigger>
        <TooltipContent className="max-w-96 whitespace-pre-wrap">{error ?? tip}</TooltipContent>
      </Tooltip>
      <span className="shrink-0 font-mono text-xs font-semibold">{param.id}</span>
      <span className="min-w-0 truncate text-xs text-muted-foreground" title={param.label}>{param.label}</span>
      <span className="grow" />
      <Button variant="ghost" size="icon-xs" className="nodrag shrink-0" aria-label={`Open ${param.id} in Mappings`}
        title="Open in Mappings" onClick={(e) => { e.stopPropagation(); onOpen(param.id) }}>
        <SquareArrowOutUpRightIcon />
      </Button>
      <Handle type="source" position={Position.Right} isConnectable={false} className="!opacity-0" />
    </div>
  )
})

export type GroupNodeData = { ifcClass: string, sections: PlacedSection[], emphasis: Emphasis }
export type GroupNodeType = Node<GroupNodeData, 'group'>

export const GroupNode = memo(function GroupNode({ data }: NodeProps<GroupNodeType>) {
  return (
    <div className={cn('h-full w-full rounded-lg border border-dashed bg-muted/40', emphasis(data.emphasis))}>
      <div className="px-3 pt-2 font-mono text-xs font-semibold text-primary">{data.ifcClass}</div>
      {data.sections.map((s) => (
        <div key={s.key} className="absolute right-3 left-3 flex items-center gap-1.5 text-[10px] text-muted-foreground"
          style={{ top: s.y, height: SECTION_HEADER }}>
          <span className="font-semibold tracking-wide uppercase">{s.title}</span>
          {s.standard !== null && <SetBadge standard={s.standard} />}
        </div>
      ))}
      <Handle id="out" type="source" position={Position.Bottom} isConnectable={false} className="!opacity-0" />
      <Handle id="in" type="target" position={Position.Top} isConnectable={false} className="!opacity-0" />
    </div>
  )
})

/** `uses`: parameters using it in the whole mapping; `shown`: of those, the ones the filter shows. */
export type DepNodeData = { node: DependencyNode, label: string, uses: number, shown: number, emphasis: Emphasis }
export type DepNodeType = Node<DepNodeData, 'dep'>

const KIND = { condition: 'filter', value: 'value read', class: 'any element' } as const

export const DepNode = memo(function DepNode({ data }: NodeProps<DepNodeType>) {
  const { node, uses, shown } = data
  const usedBy = `used by ${uses} parameter${uses === 1 ? '' : 's'}${shown < uses ? ` (${shown} shown)` : ''}`
  return (
    <div className={cn(
      'flex h-full w-full items-center gap-2 rounded-md border bg-card px-2.5 text-card-foreground',
      node.kind === 'value' && 'border-primary/40',
      data.emphasis === 'highlighted' && 'border-primary ring-2 ring-primary/30', emphasis(data.emphasis),
    )} title={`${node.label}\n${KIND[node.kind]} · ${usedBy}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} className="!opacity-0" />
      <span className={cn('min-w-0 truncate font-mono text-xs', node.kind === 'class' && 'italic text-muted-foreground')}>
        {node.kind === 'class' ? `${node.label} (any)` : data.label}
      </span>
      <span className="grow" />
      <span className="shrink-0 rounded-full bg-muted px-1.5 text-[10px] text-muted-foreground tabular-nums">{uses}</span>
    </div>
  )
})
