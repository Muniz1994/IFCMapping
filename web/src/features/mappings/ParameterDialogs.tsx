import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { api, call, type Parameter } from '@/api/client'
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { patchParameter, setState } from '@/state/mapping'
import { useUi } from '@/state/ui'

interface ParameterDialogProps {
  /** The parameter to edit, or null to add one. */
  param: Parameter | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

/** Add a parameter, or edit one's label, unit and notes (the id is fixed once created). */
export function ParameterDialog({ param, open, onOpenChange }: ParameterDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open && <ParameterForm param={param} onDone={() => onOpenChange(false)} />}
      </DialogContent>
    </Dialog>
  )
}

function ParameterForm({ param, onDone }: { param: Parameter | null; onDone: () => void }) {
  const qc = useQueryClient()
  const revealParameter = useUi((s) => s.revealParameter)
  const [id, setId] = useState(param?.id ?? '')
  const [label, setLabel] = useState(param?.label ?? '')
  const [unit, setUnit] = useState(param?.unit ?? '')
  const [notes, setNotes] = useState(param?.notes ?? '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (param) {
        await patchParameter(qc, param.id, { label: label.trim(), unit: unit.trim() || null, notes: notes.trim() })
      } else {
        const done = await call(api.POST('/api/parameters', { body: { id, label, unit: unit || null, notes } }))
        setState(qc, done.state)
        revealParameter(id.trim())
        toast.success(done.message)
      }
      onDone()
    } catch (err) {
      setError((err as Error).message) // the dialog stays open
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{param ? `Parameter ${param.id}` : 'Add parameter'}</DialogTitle>
        <DialogDescription>{param ? 'The id identifies the parameter in the form and cannot change.' : 'The id must match the form field the value goes to.'}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="param-id">Id</Label>
        <Input id="param-id" value={id} onChange={(e) => setId(e.target.value)} readOnly={!!param} autoFocus={!param}
          className="font-mono" aria-invalid={!!error && !param} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="param-label">Label</Label>
        <Input id="param-label" value={label} onChange={(e) => setLabel(e.target.value)} autoFocus={!!param} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="param-unit">Unit</Label>
        <Input id="param-unit" value={unit} onChange={(e) => setUnit(e.target.value)} className="w-32" />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="param-notes">Notes (also read by the assistant)</Label>
        <Textarea id="param-notes" value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} />
      </div>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <DialogFooter>
        <Button type="button" variant="ghost" onClick={onDone}>Cancel</Button>
        <Button type="submit" disabled={busy}>Save</Button>
      </DialogFooter>
    </form>
  )
}

interface DeleteDialogProps {
  param: Parameter
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DeleteParameterDialog({ param, open, onOpenChange }: DeleteDialogProps) {
  const qc = useQueryClient()

  async function remove() {
    try {
      const done = await call(api.DELETE('/api/parameters/{param_id}', { params: { path: { param_id: param.id } } }))
      setState(qc, done.state)
      toast.success(done.message)
    } catch (err) {
      toast.error((err as Error).message)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete parameter {param.id}?</AlertDialogTitle>
          <AlertDialogDescription>{param.label || param.id}{param.unit ? ` [${param.unit}]` : ''}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={remove}>Delete</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
