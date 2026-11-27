import { useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import type { ModelLoaded } from '@/api/client'
import { upload } from '@/lib/transfer'
import { checkAll, setState } from '@/state/mapping'
import { useUi } from '@/state/ui'
import { UploadDialog } from './UploadDialog'

/** Load an IFC model: upload progress, then "Opening…" while the server parses it. */
export function ModelDialog() {
  const qc = useQueryClient()
  const open = useUi((s) => s.modelDialogOpen)
  const setOpen = useUi((s) => s.setModelDialogOpen)

  async function load(file: File) {
    const id = toast.loading(`Uploading ${file.name}…`, { description: '0%' })
    try {
      const result = await upload<ModelLoaded>('/api/model', file, (fraction) => {
        if (fraction < 1) toast.loading(`Uploading ${file.name}…`, { id, description: `${Math.round(fraction * 100)}%` })
        else toast.loading(`Opening ${file.name}…`, { id, description: 'Reading the model' })
      })
      setState(qc, result.state)
      toast.success(result.message, { id, description: undefined })
      if (result.schema_message) toast.info(result.schema_message)
      await checkAll(qc)
    } catch (err) {
      toast.error(`Could not load ${file.name}`, { id, description: (err as Error).message })
    }
  }

  return (
    <UploadDialog
      open={open}
      onOpenChange={setOpen}
      title="Load an IFC model"
      description="It stays on this computer. The assistant only gets a short summary of it."
      accept=".ifc"
      onFile={load}
    />
  )
}
