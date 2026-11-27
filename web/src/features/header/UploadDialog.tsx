import { UploadIcon } from 'lucide-react'
import { useRef, useState, type DragEvent } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { cn } from '@/lib/utils'

interface UploadDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  accept: string
  /** Called with the chosen file; the dialog closes first. */
  onFile: (file: File) => void
}

/** Pick or drop one file. */
export function UploadDialog({ open, onOpenChange, title, description, accept, onFile }: UploadDialogProps) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)

  function choose(file: File | undefined) {
    if (!file) return
    onOpenChange(false)
    onFile(file)
  }

  function drop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    choose(e.dataTransfer.files[0])
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        <button
          type="button"
          onClick={() => input.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setOver(true) }}
          onDragLeave={() => setOver(false)}
          onDrop={drop}
          className={cn(
            'flex flex-col items-center gap-2 rounded-lg border border-dashed p-8 text-sm text-muted-foreground transition-colors',
            'hover:border-ring hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            over && 'border-ring bg-accent text-foreground',
          )}
        >
          <UploadIcon className="size-6" />
          <span>Drop a <span className="font-mono">{accept}</span> file here, or click to choose one</span>
        </button>
        <input ref={input} type="file" accept={accept} hidden onChange={(e) => {
          choose(e.target.files?.[0])
          e.target.value = ''
        }} />
      </DialogContent>
    </Dialog>
  )
}
