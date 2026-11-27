import { describe, expect, it } from 'vitest'
import { readEvents } from './sse'

function streamOf(chunks: (string | Uint8Array)[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder()
  return new ReadableStream({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(typeof chunk === 'string' ? encoder.encode(chunk) : chunk)
      controller.close()
    },
  })
}

async function collect(chunks: (string | Uint8Array)[]) {
  const events: unknown[] = []
  await readEvents(streamOf(chunks), (e) => events.push(e))
  return events
}

describe('readEvents', () => {
  it('reads whole events', async () => {
    expect(await collect(['data: {"type":"user","text":"hi"}\n\ndata: {"type":"done","usage":"x"}\n\n']))
      .toEqual([{ type: 'user', text: 'hi' }, { type: 'done', usage: 'x' }])
  })

  it('joins events split mid-line and between the blank-line separator', async () => {
    expect(await collect(['da', 'ta: {"type":"te', 'xt","text":"Ol', 'á"}\n', '\ndata: {"type":"stopped"}\n', '\n']))
      .toEqual([{ type: 'text', text: 'Olá' }, { type: 'stopped' }])
  })

  it('handles a multi-byte character split across chunks', async () => {
    const bytes = new TextEncoder().encode('data: {"type":"text","text":"Área"}\n\n')
    const cut = bytes.indexOf(0xc3) + 1 // inside the two bytes of "Á"
    expect(await collect([bytes.slice(0, cut), bytes.slice(cut)])).toEqual([{ type: 'text', text: 'Área' }])
  })

  it('accepts CRLF separators and a final event without a separator', async () => {
    expect(await collect(['data: {"a":1}\r\n\r\ndata: {"b":2}'])).toEqual([{ a: 1 }, { b: 2 }])
  })
})
