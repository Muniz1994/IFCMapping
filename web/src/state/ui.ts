// Browser-side state that isn't the mapping: filters, the assistant panel, and each parameter's
// latest check and value. The mapping itself lives on the server (see state/mapping.ts).
import { create } from 'zustand'
import type { Row, Severity } from '@/api/client'
import type { StatusFilter } from '@/lib/status'
import { readStored, writeStored } from '@/lib/storage'

/** Kinds of IFC data in the Information requirements tab. */
export type DataCategory = 'type' | 'attribute' | 'property' | 'quantity'
export type RequirementsView = 'inventory' | 'graph'

/** Whether the assistant panel is open, remembered per browser ("open" / "closed"); closed by default. */
export const ASSISTANT_KEY = 'ifcm-assistant'

interface UiState {
  filterText: string
  statusFilter: StatusFilter
  tab: string
  assistantOpen: boolean
  modelDialogOpen: boolean
  /** Text placed in the assistant input from elsewhere ("Ask the assistant"); token changes on each request. */
  chatDraft: { text: string; token: number }
  /** Parameter to show and scroll to; token changes on each request. */
  reveal: { id: string; token: number } | null
  /** Most severe diagnostic of each parameter's query, from the editor's lint or a batch check. */
  severities: Record<string, Severity | null>
  /** Latest value of each parameter (null: not evaluated). */
  values: Record<string, Row | null>
  /** Incremented to make every editor re-check its query (model or schema changed). */
  relintToken: number
  /** Information requirements tab: the view shown and the categories hidden in both views. */
  requirementsView: RequirementsView
  hiddenCategories: DataCategory[]
  /** Graph nodes to highlight when the Graph view next shows ("Show in graph"); token changes on each request. */
  graphFocus: { nodes: string[]; token: number } | null

  setFilterText: (text: string) => void
  setStatusFilter: (filter: StatusFilter) => void
  setTab: (tab: string) => void
  setAssistantOpen: (open: boolean) => void
  setModelDialogOpen: (open: boolean) => void
  askAssistant: (text: string) => void
  revealParameter: (id: string) => void
  setSeverity: (id: string, severity: Severity | null) => void
  setValue: (id: string, row: Row | null) => void
  setChecks: (severities: Record<string, Severity | null>, values: Record<string, Row | null> | null) => void
  clearValues: () => void
  relintAll: () => void
  setRequirementsView: (view: RequirementsView) => void
  toggleCategory: (category: DataCategory) => void
  showInGraph: (nodes: string[]) => void
}

export const useUi = create<UiState>((set) => ({
  filterText: '',
  statusFilter: 'all',
  tab: 'mappings',
  assistantOpen: readStored(ASSISTANT_KEY) === 'open',
  modelDialogOpen: false,
  chatDraft: { text: '', token: 0 },
  reveal: null,
  severities: {},
  values: {},
  relintToken: 0,
  requirementsView: 'inventory',
  hiddenCategories: [],
  graphFocus: null,

  setFilterText: (filterText) => set({ filterText }),
  setStatusFilter: (statusFilter) => set({ statusFilter }),
  setTab: (tab) => set({ tab }),
  setAssistantOpen: (assistantOpen) => set({ assistantOpen }),
  setModelDialogOpen: (modelDialogOpen) => set({ modelDialogOpen }),
  askAssistant: (text) => set((s) => ({ assistantOpen: true, chatDraft: { text, token: s.chatDraft.token + 1 } })),
  revealParameter: (id) => set((s) => ({ tab: 'mappings', reveal: { id, token: (s.reveal?.token ?? 0) + 1 } })),
  setSeverity: (id, severity) => set((s) => ({ severities: { ...s.severities, [id]: severity } })),
  setValue: (id, row) => set((s) => ({ values: { ...s.values, [id]: row } })),
  setChecks: (severities, values) => set((s) => ({
    severities: { ...s.severities, ...severities },
    values: values ? { ...s.values, ...values } : s.values,
  })),
  clearValues: () => set({ values: {} }),
  relintAll: () => set((s) => ({ relintToken: s.relintToken + 1 })),
  setRequirementsView: (requirementsView) => set({ requirementsView }),
  toggleCategory: (category) => set((s) => ({
    hiddenCategories: s.hiddenCategories.includes(category)
      ? s.hiddenCategories.filter((c) => c !== category)
      : [...s.hiddenCategories, category],
  })),
  showInGraph: (nodes) => set((s) => ({
    requirementsView: 'graph', graphFocus: { nodes, token: (s.graphFocus?.token ?? 0) + 1 },
  })),
}))

useUi.subscribe((s, prev) => {
  if (s.assistantOpen !== prev.assistantOpen) writeStored(ASSISTANT_KEY, s.assistantOpen ? 'open' : 'closed')
})
