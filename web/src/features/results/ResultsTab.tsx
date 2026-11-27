import { useQuery, useQueryClient } from '@tanstack/react-query'
import { CircleCheckIcon, CircleIcon, CircleXIcon, DownloadIcon, LoaderIcon, PlayIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api, call, type ResultRow, type Results } from '@/api/client'
import { XmlPreview } from '@/components/XmlPreview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { download } from '@/lib/transfer'
import { useLoadedState } from '@/state/mapping'
import { useUi } from '@/state/ui'

const RESULTS_KEY = ['results'] as const
const FORM_KEY = ['form-preview'] as const

const STATUS: Record<ResultRow['status'], { icon: typeof CircleIcon; className: string; label: string }> = {
  ok: { icon: CircleCheckIcon, className: 'text-success', label: 'Filled' },
  empty: { icon: CircleIcon, className: 'text-muted-foreground', label: 'Empty' },
  error: { icon: CircleXIcon, className: 'text-danger', label: 'Error' },
}

export function ResultsTab() {
  const qc = useQueryClient()
  const state = useLoadedState()
  const setModelDialogOpen = useUi((s) => s.setModelDialogOpen)
  const [decimals, setDecimals] = useState(state.decimals)
  const [running, setRunning] = useState(false)
  const results = useQuery({ queryKey: RESULTS_KEY, queryFn: () => call(api.GET('/api/results')) })
  const form = useQuery({
    queryKey: FORM_KEY,
    queryFn: () => call(api.GET('/api/form/preview')),
    enabled: !!results.data,
  })

  async function runAll() {
    if (!state.model) {
      toast.warning('Load an IFC model first.')
      setModelDialogOpen(true)
      return
    }
    setRunning(true)
    try {
      const data = await call(api.POST('/api/run-all', { body: { decimals } }))
      qc.setQueryData<Results | null>(RESULTS_KEY, data)
      await qc.invalidateQueries({ queryKey: FORM_KEY })
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setRunning(false)
    }
  }

  const data = results.data
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={runAll} disabled={running}>
          {running ? <LoaderIcon className="animate-spin" /> : <PlayIcon />}Run all queries
        </Button>
        <div className="flex items-center gap-2">
          <Label htmlFor="decimals" className="text-sm font-normal text-muted-foreground">Decimal places</Label>
          <Input id="decimals" type="number" min={0} max={6} step={1} value={decimals} className="w-16"
            onChange={(e) => setDecimals(Math.max(0, Math.min(6, Math.round(Number(e.target.value) || 0))))} />
        </div>
        <span className="grow" />
        {data && (
          <span className="text-xs text-muted-foreground" aria-live="polite">
            {data.filled} filled · {data.empty} empty · {data.errors} errors
          </span>
        )}
      </div>

      <div className="overflow-hidden rounded-xl border bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-8"><span className="sr-only">Status</span></TableHead>
              <TableHead>Code</TableHead>
              <TableHead>Parameter</TableHead>
              <TableHead className="text-right">Value</TableHead>
              <TableHead>Unit</TableHead>
              <TableHead>Message</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data?.rows.map((row) => {
              const { icon: Icon, className, label } = STATUS[row.status]
              return (
                <TableRow key={row.id}>
                  <TableCell>
                    <Tooltip>
                      <TooltipTrigger asChild><Icon className={`size-4 ${className}`} aria-label={label} /></TooltipTrigger>
                      <TooltipContent>{label}</TooltipContent>
                    </Tooltip>
                  </TableCell>
                  <TableCell className="font-mono text-xs">{row.id}</TableCell>
                  <TableCell className="max-w-72 whitespace-normal">{row.label}</TableCell>
                  <TableCell className="text-right font-mono">{row.text}</TableCell>
                  <TableCell>{row.unit}</TableCell>
                  <TableCell className="max-w-80 whitespace-normal text-xs text-muted-foreground">{row.message}</TableCell>
                </TableRow>
              )
            })}
            {!data && (
              <TableRow>
                <TableCell colSpan={6} className="py-8 text-center text-muted-foreground">
                  Run all queries to fill the form from the model.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>

      {data && (
        <div className="flex flex-col items-start gap-2">
          <Button variant="outline" onClick={() => download('/api/form/download')}><DownloadIcon />Download filled form</Button>
          {form.data && <XmlPreview xml={form.data.xml} />}
        </div>
      )}
    </div>
  )
}
