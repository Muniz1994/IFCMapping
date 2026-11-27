import { useQueryClient } from '@tanstack/react-query'
import { ListChecksIcon, NotebookPenIcon, TableIcon } from 'lucide-react'
import { useEffect, useRef } from 'react'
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
  const assistantOpen = useUi((s) => s.assistantOpen)
  const checked = useRef(false)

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
            <Tabs value={tab} onValueChange={setTab} className="mx-auto w-full max-w-5xl gap-3 p-4">
              <TabsList>
                <TabsTrigger value="mappings"><NotebookPenIcon />Mappings</TabsTrigger>
                <TabsTrigger value="results"><TableIcon />Results &amp; form</TabsTrigger>
                <TabsTrigger value="ids"><ListChecksIcon />IDS</TabsTrigger>
              </TabsList>
              <TabsContent value="mappings" forceMount className="data-[state=inactive]:hidden">
                <MappingsTab />
              </TabsContent>
              <TabsContent value="results" forceMount className="data-[state=inactive]:hidden">
                <ResultsTab />
              </TabsContent>
              <TabsContent value="ids" forceMount className="data-[state=inactive]:hidden">
                <IdsTab />
              </TabsContent>
            </Tabs>
          </main>
        </ResizablePanel>
        {assistantOpen && (
          <>
            <ResizableHandle />
            <ResizablePanel id="assistant" defaultSize={460} minSize={320} maxSize="60">
              <AssistantPanel />
            </ResizablePanel>
          </>
        )}
      </ResizablePanelGroup>
    </div>
  )
}
