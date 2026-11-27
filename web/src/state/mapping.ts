// The mapping lives on the server; the query cache holds this tab's copy. Small edits update the
// cache immediately and send a PATCH; anything bigger replaces the cache with the server's state.
import { useQuery, type QueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { toast } from 'sonner'
import { api, call, clientId, type Parameter, type Row, type State } from '@/api/client'
import { worst } from '@/lib/status'
import { useUi } from './ui'

export const STATE_KEY = ['state'] as const

const fetchState = () => call(api.GET('/api/state'))

// Always stale, so returning to the tab refetches it and shows changes made in another tab.
const stateQuery = { queryKey: STATE_KEY, queryFn: fetchState, staleTime: 0, refetchOnWindowFocus: 'always' } as const

export function useAppState() {
  return useQuery(stateQuery)
}

/** Whether a model is loaded (re-renders only when that changes). */
export function useHasModel(): boolean {
  return useQuery({ ...stateQuery, select: (s) => s.model !== null }).data ?? false
}

/** The current state; only for components rendered after it loaded. */
export function useLoadedState(): State {
  const { data } = useAppState()
  if (!data) throw new Error('state not loaded')
  return data
}

export function setState(qc: QueryClient, state: State): void {
  qc.setQueryData(STATE_KEY, state)
}

function updateState(qc: QueryClient, update: (state: State) => State): void {
  qc.setQueryData<State>(STATE_KEY, (state) => (state ? update(state) : state))
}

type ParameterPatch = Partial<Pick<Parameter, 'query' | 'label' | 'unit' | 'notes'>>

/** Change fields of a parameter: shown at once, then stored on the server. */
export async function patchParameter(qc: QueryClient, id: string, patch: ParameterPatch): Promise<void> {
  updateState(qc, (s) => ({
    ...s,
    parameters: s.parameters.map((p) => (p.id === id ? { ...p, ...patch, unit: 'unit' in patch ? patch.unit || null : p.unit } : p)),
  }))
  const change = await call(api.PATCH('/api/parameters/{param_id}', { params: { path: { param_id: id } }, body: patch }))
  updateState(qc, (s) => ({ ...s, version: change.version, dirty: change.dirty, changed_by: clientId }))
}

// ---- checks and values ----------------------------------------------------------------------

const evaluations = new Map<string, number>()

/** Evaluate one parameter's query against the loaded model; older results never overwrite newer ones. */
export async function evaluateParameter(qc: QueryClient, id: string, query: string): Promise<Row | null> {
  const state = qc.getQueryData<State>(STATE_KEY)
  const ui = useUi.getState()
  const mine = (evaluations.get(id) ?? 0) + 1
  evaluations.set(id, mine)
  if (!state?.model) {
    ui.setValue(id, null)
    return null
  }
  try {
    const row = await call(api.POST('/api/evaluate', { body: { id, query } }))
    if (evaluations.get(id) === mine) ui.setValue(id, row)
    return row
  } catch (err) {
    if (evaluations.get(id) === mine) ui.setValue(id, { id, text: '', status: 'error', message: (err as Error).message })
    return null
  }
}

/** Check every query, and evaluate them when a model is loaded (after a model load or schema change). */
export async function checkAll(qc: QueryClient): Promise<void> {
  const batch = await call(api.POST('/api/evaluate-batch'))
  for (const result of batch.results) evaluations.set(result.id, (evaluations.get(result.id) ?? 0) + 1)
  const state = qc.getQueryData<State>(STATE_KEY)
  useUi.getState().setChecks(
    Object.fromEntries(batch.results.map((r) => [r.id, worst(r.severity ? [r.severity] : [])])),
    state?.model ? Object.fromEntries(batch.results.map((r) => [r.id, r.row])) : null,
  )
  if (!state?.model) useUi.getState().clearValues()
  useUi.getState().relintAll()
}

// ---- staleness --------------------------------------------------------------------------------

/** Tell the user when a refetch brings changes made in another tab (design D9). */
export function useOtherTabChanges(state: State | undefined): void {
  const seen = useRef<{ session: string; version: number } | null>(null)
  useEffect(() => {
    if (!state) return
    const before = seen.current
    seen.current = { session: state.session_id, version: state.version }
    if (!before || before.session !== state.session_id) return
    if (state.version > before.version && state.changed_by && state.changed_by !== clientId) {
      toast.info('The mapping was changed in another tab.', {
        id: 'other-tab',
        description: 'This page now shows those changes. Reload to be sure everything is current.',
        action: { label: 'Reload', onClick: () => window.location.reload() },
        duration: 10_000,
      })
    }
  }, [state])
}
