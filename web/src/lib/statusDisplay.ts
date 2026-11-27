// How a parameter's status is shown: icon, colour and tooltip (Mappings tab and Dependencies graph).
import { CircleCheckIcon, CircleIcon, CircleXIcon, TriangleAlertIcon } from 'lucide-react'
import type { ParamStatus } from './status'

export const STATUS: Record<ParamStatus, { icon: typeof CircleIcon; className: string; tip: string }> = {
  empty: { icon: CircleIcon, className: 'text-muted-foreground', tip: 'No query yet' },
  ok: { icon: CircleCheckIcon, className: 'text-success', tip: 'Valid' },
  warning: { icon: TriangleAlertIcon, className: 'text-warning', tip: 'Has warnings' },
  error: { icon: CircleXIcon, className: 'text-danger', tip: 'Has errors' },
}
