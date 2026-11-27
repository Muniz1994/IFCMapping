import { afterEach, describe, expect, it, vi } from 'vitest'

/** A localStorage stand-in; `broken` makes every call throw, like blocked site data. */
function fakeStorage(initial: Record<string, string> = {}, broken = false) {
  const data = new Map(Object.entries(initial))
  const fail = () => { throw new Error('SecurityError') }
  return {
    data,
    getItem: (key: string) => (broken ? fail() : data.get(key) ?? null),
    setItem: (key: string, value: string) => (broken ? fail() : void data.set(key, value)),
  }
}

/** Load a fresh store, so it reads the given storage when it is created. */
async function loadUi(storage: ReturnType<typeof fakeStorage>) {
  vi.stubGlobal('localStorage', storage)
  vi.resetModules()
  return import('./ui')
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('assistant panel open state', () => {
  it('is closed when nothing is stored', async () => {
    const { useUi } = await loadUi(fakeStorage())
    expect(useUi.getState().assistantOpen).toBe(false)
  })

  it('is open when the browser remembered it open', async () => {
    const { useUi } = await loadUi(fakeStorage({ 'ifcm-assistant': 'open' }))
    expect(useUi.getState().assistantOpen).toBe(true)
  })

  it('is closed for "closed" or an unknown value', async () => {
    expect((await loadUi(fakeStorage({ 'ifcm-assistant': 'closed' }))).useUi.getState().assistantOpen).toBe(false)
    expect((await loadUi(fakeStorage({ 'ifcm-assistant': 'yes' }))).useUi.getState().assistantOpen).toBe(false)
  })

  it('remembers each toggle', async () => {
    const storage = fakeStorage()
    const { useUi } = await loadUi(storage)
    useUi.getState().setAssistantOpen(true)
    expect(storage.data.get('ifcm-assistant')).toBe('open')
    useUi.getState().setAssistantOpen(false)
    expect(storage.data.get('ifcm-assistant')).toBe('closed')
  })

  it('remembers the panel opened by "Ask the assistant"', async () => {
    const storage = fakeStorage()
    const { useUi } = await loadUi(storage)
    useUi.getState().askAssistant('Help me with AISU003')
    expect(useUi.getState().assistantOpen).toBe(true)
    expect(storage.data.get('ifcm-assistant')).toBe('open')
  })

  it('starts closed and still toggles when storage is unavailable', async () => {
    const { useUi } = await loadUi(fakeStorage({}, true))
    expect(useUi.getState().assistantOpen).toBe(false)
    useUi.getState().setAssistantOpen(true)
    expect(useUi.getState().assistantOpen).toBe(true)
  })
})
