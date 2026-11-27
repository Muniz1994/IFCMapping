// Reading the assistant's server-sent events from a fetch response (EventSource can't POST).
import { ApiError, clientId, errorMessage, type ChatEvent } from '@/api/client'

/**
 * Parse an SSE byte stream into the JSON payloads of its `data:` lines. Events are separated by a
 * blank line and may arrive split across chunks at any point, even mid-line or mid-character.
 */
export async function readEvents<T>(body: ReadableStream<Uint8Array>, onEvent: (event: T) => void): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder() // in stream mode it keeps a character split across chunks
  let buffer = ''
  const flush = (block: string) => {
    const data = block.split(/\r?\n/).filter((line) => line.startsWith('data:')).map((line) => line.slice(5).replace(/^ /, ''))
    if (data.length) onEvent(JSON.parse(data.join('\n')) as T)
  }
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let end: RegExpExecArray | null
    while ((end = /\r?\n\r?\n/.exec(buffer))) {
      flush(buffer.slice(0, end.index))
      buffer = buffer.slice(end.index + end[0].length)
    }
  }
  buffer += decoder.decode()
  if (buffer.trim()) flush(buffer)
}

/** Send a message and call `onEvent` for each event of the streamed reply. Abort `signal` to stop it. */
export async function streamChat(text: string, signal: AbortSignal, onEvent: (event: ChatEvent) => void): Promise<void> {
  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Client-Id': clientId },
    body: JSON.stringify({ text }),
    signal,
  })
  if (!response.ok || !response.body) {
    const body = await response.json().catch(() => undefined)
    throw new ApiError(response.status, errorMessage(body, response.status))
  }
  await readEvents<ChatEvent>(response.body, onEvent)
}
