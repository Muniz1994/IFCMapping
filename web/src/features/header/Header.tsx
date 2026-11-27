import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  BookOpenIcon, BoxIcon, DownloadIcon, EllipsisVerticalIcon, FileInputIcon, FolderOpenIcon, SaveIcon, SparklesIcon,
} from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api, call, type Done } from '@/api/client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { ThemeMenu } from '@/features/theme/ThemeMenu'
import { download, upload } from '@/lib/transfer'
import { cn } from '@/lib/utils'
import { checkAll, setState, useLoadedState } from '@/state/mapping'
import { useUi } from '@/state/ui'
import { Markdown } from './Markdown'
import { ModelDialog } from './ModelDialog'
import { UploadDialog } from './UploadDialog'

export function Header() {
  const qc = useQueryClient()
  const state = useLoadedState()
  const assistantOpen = useUi((s) => s.assistantOpen)
  const setAssistantOpen = useUi((s) => s.setAssistantOpen)
  const setModelDialogOpen = useUi((s) => s.setModelDialogOpen)
  const [dialog, setDialog] = useState<'mapping' | 'template' | 'reference' | null>(null)

  async function save() {
    try {
      const done = await call(api.POST('/api/mapping/save'))
      setState(qc, done.state)
      toast.success(done.message)
    } catch (err) {
      toast.error(`Could not save: ${(err as Error).message}`)
    }
  }

  async function setSchema(schema: string) {
    try {
      setState(qc, await call(api.PUT('/api/schema', { body: { ifc_schema: schema } })))
      await checkAll(qc)
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  async function uploadFile(url: string, file: File) {
    try {
      const done = await upload<Done>(url, file)
      setState(qc, done.state)
      toast.success(done.message)
      await checkAll(qc)
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  const model = state.model
  return (
    <header className="sticky top-0 z-20 flex items-center gap-3 border-b bg-background/80 px-4 py-2 backdrop-blur-md">
      {/* The app's icon, lighter in dark mode (built from public/icon.svg by `npm run icons`). The hidden
          one is display:none, so "IFCMapping" is announced once. */}
      <img src="/logo.svg" alt="IFCMapping" className="size-6 shrink-0 dark:hidden" />
      <img src="/logo-dark.svg" alt="IFCMapping" className="hidden size-6 shrink-0 dark:block" />
      <span className="hidden min-w-0 truncate text-xs text-muted-foreground md:inline">
        {state.form.name}: {state.template_name} · {state.parameters.length} parameters
      </span>
      <span className="grow" />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant="outline" size="sm" onClick={() => setModelDialogOpen(true)}
            className={cn('max-w-72', model && 'border-primary/60 text-primary')}>
            <BoxIcon />
            <span className="truncate">{model ? `${model.name} · ${model.ifc_schema}` : 'No model'}</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent>Load an IFC model</TooltipContent>
      </Tooltip>
      <Select value={state.ifc_schema} onValueChange={setSchema}>
        <Tooltip>
          <TooltipTrigger asChild>
            <SelectTrigger size="sm" className="w-36" aria-label="IFC schema"><SelectValue /></SelectTrigger>
          </TooltipTrigger>
          <TooltipContent>IFC schema for checking and IDS</TooltipContent>
        </Tooltip>
        <SelectContent>
          {state.ifc_schemas.map((schema) => <SelectItem key={schema} value={schema}>{schema}</SelectItem>)}
        </SelectContent>
      </Select>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button size="sm" onClick={save} variant={state.dirty ? 'default' : 'outline'} className="relative">
            <SaveIcon />Save
            {state.dirty && <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-background bg-warning" />}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{state.dirty ? 'Unsaved changes: save to mapping.json' : 'All changes saved'}</TooltipContent>
      </Tooltip>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label="More"><EllipsisVerticalIcon /></Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => download('/api/mapping/download')}><DownloadIcon />Download mapping</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog('mapping')}><FolderOpenIcon />Open mapping or queries file…</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setDialog('template')}><FileInputIcon />Load form template…</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog('reference')}><BookOpenIcon />Query language reference</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ThemeMenu />
      <Tooltip>
        <TooltipTrigger asChild>
          <Button variant={assistantOpen ? 'secondary' : 'ghost'} size="icon" aria-label="Assistant" aria-pressed={assistantOpen}
            onClick={() => setAssistantOpen(!assistantOpen)}>
            <SparklesIcon />
          </Button>
        </TooltipTrigger>
        <TooltipContent>Assistant</TooltipContent>
      </Tooltip>

      <ModelDialog />
      <UploadDialog
        open={dialog === 'mapping'}
        onOpenChange={(open) => setDialog(open ? 'mapping' : null)}
        title="Open a mapping"
        description="A mapping.json replaces the current mapping. A flat queries.json ({id: query}) only sets the queries of matching parameters."
        accept=".json"
        onFile={(file) => uploadFile('/api/mapping/open', file)}
      />
      <UploadDialog
        open={dialog === 'template'}
        onOpenChange={(open) => setDialog(open ? 'template' : null)}
        title="Load a form template"
        description="Parameters missing from the mapping are added; existing queries are kept."
        accept={state.form.template_suffix}
        onFile={(file) => uploadFile('/api/template', file)}
      />
      <ReferenceDialog open={dialog === 'reference'} onOpenChange={(open) => setDialog(open ? 'reference' : null)} />
    </header>
  )
}

function ReferenceDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const reference = useQuery({
    queryKey: ['reference'],
    queryFn: () => call(api.GET('/api/reference')),
    enabled: open,
    staleTime: Infinity,
  })
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>Query language reference</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[70vh] pr-3">
          {reference.data ? <Markdown>{reference.data.markdown}</Markdown> : <p className="text-sm text-muted-foreground">Loading…</p>}
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
