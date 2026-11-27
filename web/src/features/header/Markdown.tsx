import ReactMarkdown from 'react-markdown'
import { cn } from '@/lib/utils'

/** Markdown in the app's type styles (reference, assistant replies). */
export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('markdown text-sm leading-relaxed', className)}>
      <ReactMarkdown>{children}</ReactMarkdown>
    </div>
  )
}
