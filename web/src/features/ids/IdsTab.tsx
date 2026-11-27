import { DownloadIcon, ListChecksIcon, LoaderIcon, TriangleAlertIcon, WandSparklesIcon } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { api, call, type IdsOut } from '@/api/client'
import { XmlPreview } from '@/components/XmlPreview'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { download } from '@/lib/transfer'
import { useLoadedState } from '@/state/mapping'

export function IdsTab() {
  const state = useLoadedState()
  const [title, setTitle] = useState('INE - Edificação e Demolição')
  const [dataTypes, setDataTypes] = useState('')
  const [ids, setIds] = useState<IdsOut | null>(null)
  const [busy, setBusy] = useState(false)

  async function generate() {
    setBusy(true)
    setIds(null)
    try {
      setIds(await call(api.POST('/api/ids', { body: { title, data_types: dataTypes } })))
    } catch (err) {
      toast.error((err as Error).message)
    } finally {
      setBusy(false)
    }
  }

  async function fillFromModel() {
    if (!state.model) {
      toast.warning('Load an IFC model first.')
      return
    }
    try {
      const types = await call(api.GET('/api/ids/data-types'))
      setDataTypes(types.text)
      toast(`${types.count} data types from the model.`)
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted-foreground">Every attribute and property the queries read becomes an IDS requirement.</p>
      <div className="grid gap-2">
        <Label htmlFor="ids-title">IDS title</Label>
        <Input id="ids-title" value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="ids-types">Property data types (optional, one per line)</Label>
        <Textarea id="ids-types" value={dataTypes} onChange={(e) => setDataTypes(e.target.value)} rows={4}
          className="font-mono text-xs" placeholder="Qto_SpaceBaseQuantities.GrossFloorArea=IFCAREAMEASURE" />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button onClick={generate} disabled={busy}>
          {busy ? <LoaderIcon className="animate-spin" /> : <ListChecksIcon />}Generate IDS
        </Button>
        <Button variant="ghost" onClick={fillFromModel}><WandSparklesIcon />Fill data types from model</Button>
      </div>
      {ids && (
        <div className="flex flex-col items-start gap-2">
          {ids.warnings.length > 0 && (
            <ul className="flex w-full flex-col gap-1.5 rounded-lg border border-warning/40 bg-warning/5 p-3">
              {ids.warnings.map((warning, i) => (
                <li key={i} className="flex gap-2 text-xs">
                  <TriangleAlertIcon className="mt-0.5 size-3.5 shrink-0 text-warning" />
                  <span className="whitespace-pre-wrap">{warning}</span>
                </li>
              ))}
            </ul>
          )}
          <Button variant="outline" onClick={() => download('/api/ids/download')}><DownloadIcon />Download IDS</Button>
          <XmlPreview xml={ids.xml} />
        </div>
      )}
    </div>
  )
}
