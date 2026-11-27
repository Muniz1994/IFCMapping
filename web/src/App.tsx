import { useQueryClient } from '@tanstack/react-query'
import { ClipboardListIcon, ListChecksIcon, NotebookPenIcon, TableIcon } from 'lucide-react'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import { usePanelRef, type PanelSize } from 'react-resizable-panels'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ResizableHandle, ResizablePanel, ResizablePanelGroup } from '@/components/ui/resizable'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { AssistantPanel } from '@/features/assistant/AssistantPanel'
import { Header } from '@/features/header/Header'
import { IdsTab } from '@/features/ids/IdsTab'
import { MappingsTab } from '@/features/mappings/MappingsTab'
import { ResultsTab } from '@/features/results/ResultsTab'
import { checkAll, useAppState, useOtherTabChanges } from '@/state/mapping'
import { useUi } from '@/state/ui'

/** Width of the assistant panel when it first opens, in pixels. */
const ASSISTANT_WIDTH = 460

/** The Information requirements tab's code (and React Flow) loads only when the tab is first opened. */
const RequirementsTab = lazy(() => import('@/features/requirements/RequirementsTab'))

/** Show the startup message once per app start, not on every page reload. */
function useStartupMessage(sessionId: string | undefined, message: string | undefined) {
  useEffect(() => {
    if (!sessionId || !message) return
    try {
      if (sessionStorage.getItem('ifcm-started') === sessionId) return
      sessionStorage.setItem('ifcm-started', sessionId)
    } catch {
      // no storage: show it every time
    }
    toast(message)
  }, [sessionId, message])
}

export default function App() {
  const qc = useQueryClient()
  const state = useAppState()
  const tab = useUi((s) => s.tab)
  const setTab = useUi((s) => s.setTab)
  // Mount the Information requirements tab on first visit, then keep it (the graph keeps its zoom).
  const [requirementsOpened, setRequirementsOpened] = useState(false)
  if (tab === 'requirements' && !requirementsOpened) setRequirementsOpened(true)
  const assistantOpen = useUi((s) => s.assistantOpen)
  const setAssistantOpen = useUi((s) => s.setAssistantOpen)
  const checked = useRef(false)

  // The assistant panel stays mounted and collapses to zero width when hidden, so its input, a reply
  // in progress and its width survive closing it. The store's assistantOpen drives it.
  const assistantPanel = usePanelRef()
  const [assistantInitiallyOpen] = useState(() => useUi.getState().assistantOpen)
  const assistantWidth = useRef(ASSISTANT_WIDTH)  // width to reopen at: the default, then the last one dragged to

  useEffect(() => {
    const panel = assistantPanel.current
    if (!panel) return
    if (assistantOpen && panel.isCollapsed()) panel.resize(assistantWidth.current)
    else if (!assistantOpen && !panel.isCollapsed()) panel.collapse()
  }, [assistantOpen, assistantPanel])

  function onAssistantResize(size: PanelSize, _id: unknown, prev: PanelSize | undefined) {
    if (!prev) return  // mount
    const collapsed = size.inPixels < 1
    if (!collapsed) assistantWidth.current = size.inPixels
    // Collapsed or expanded by dragging the handle: let the header button follow.
    if (collapsed === useUi.getState().assistantOpen) setAssistantOpen(!collapsed)
  }

  useStartupMessage(state.data?.session_id, state.data?.startup_message)
  useOtherTabChanges(state.data)

  useEffect(() => {  // statuses for every parameter, and values when a model is loaded (e.g. after a reload)
    if (state.data && !checked.current) {
      checked.current = true
      checkAll(qc).catch(() => {})
    }
  }, [state.data, qc])

  if (!state.data) {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 text-sm text-muted-foreground">
        {state.error ? (
          <>
            <p>Could not reach the IFCMapping app: {state.error.message}</p>
            <Button variant="outline" size="sm" onClick={() => state.refetch()}>Try again</Button>
          </>
        ) : 'Loading…'}
      </div>
    )
  }

  return (
    <div className="flex h-dvh flex-col">
      <Header />
      <ResizablePanelGroup orientation="horizontal" className="min-h-0 grow">
        <ResizablePanel id="main" minSize={420}>
          <main className="h-full overflow-y-auto">
            {/* The Information requirements tab uses the whole main area; the others stay in a centred column. */}
            <Tabs value={tab} onValueChange={setTab} className="min-h-full gap-3 p-4">
              <div className="mx-auto w-full max-w-5xl">
                <TabsList>
                  <TabsTrigger value="mappings"><NotebookPenIcon />Mappings</TabsTrigger>
                  <TabsTrigger value="requirements"><ClipboardListIcon />Information requirements</TabsTrigger>
                  <TabsTrigger value="results"><TableIcon />Results &amp; form</TabsTrigger>
                  <TabsTrigger value="ids"><ListChecksIcon />IDS</TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="mappings" forceMount className="mx-auto w-full max-w-5xl data-[state=inactive]:hidden">
                <MappingsTab />
              </TabsContent>
              <TabsContent value="requirements" forceMount className="relative min-h-[480px] grow data-[state=inactive]:hidden">
                {requirementsOpened && (
                  <Suspense fallback={<p className="p-6 text-sm text-muted-foreground">Loading…</p>}>
                    <RequirementsTab />
                  </Suspense>
                )}
              </TabsContent>
              <TabsContent value="results" forceMount className="mx-auto w-full max-w-5xl data-[state=inactive]:hidden">
                <ResultsTab />
              </TabsContent>
              <TabsContent value="ids" forceMount className="mx-auto w-full max-w-5xl data-[state=inactive]:hidden">
                <IdsTab />
              </TabsContent>
            </Tabs>
          </main>
        </ResizablePanel>
        <ResizableHandle className={assistantOpen ? undefined : 'hidden'} disabled={!assistantOpen} />
        <ResizablePanel id="assistant" panelRef={assistantPanel} collapsible collapsedSize={0}
          defaultSize={assistantInitiallyOpen ? ASSISTANT_WIDTH : 0} minSize={320} maxSize="60" onResize={onAssistantResize}>
          {/* inert while hidden: no keyboard focus, not read out, not found by find-in-page */}
          <div className="h-full" inert={!assistantOpen}>
            <AssistantPanel />
          </div>
        </ResizablePanel>
      </ResizablePanelGroup>
    </div>
  )
}
