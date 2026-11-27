import { ChevronRightIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/utils'
import { tokenizeXml, XML_COLORS } from '@/lib/xml'

/** "Preview" that expands to show highlighted XML. */
export function XmlPreview({ xml, className }: { xml: string; className?: string }) {
  const [open, setOpen] = useState(false)
  const tokens = useMemo(() => (open ? tokenizeXml(xml) : []), [xml, open])
  return (
    <Collapsible open={open} onOpenChange={setOpen} className={cn('w-full', className)}>
      <CollapsibleTrigger className="flex items-center gap-1 text-sm font-medium text-muted-foreground hover:text-foreground">
        <ChevronRightIcon className={cn('size-4 transition-transform', open && 'rotate-90')} />
        Preview
      </CollapsibleTrigger>
      <CollapsibleContent>
        <pre className="mt-2 max-h-[28rem] overflow-auto rounded-lg border bg-card p-3 font-mono text-xs leading-relaxed">
          {tokens.map((t, i) => <span key={i} style={{ color: XML_COLORS[t.kind] }}>{t.text}</span>)}
        </pre>
      </CollapsibleContent>
    </Collapsible>
  )
}
