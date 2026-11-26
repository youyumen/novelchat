import { afterEach, describe, expect, it, vi } from 'vitest'
import { TransportError } from '../../src/core/ai/chat'
import { fetchTransport } from '../../src/platform/http'

afterEach(() => {
  vi.unstubAllGlobals()
})

const init = { headers: { 'Content-Type': 'application/json' }, body: '{}', timeoutMs: 1000 }

describe('fetchTransport', () => {
  it('发 POST，返回状态码和正文', async () => {
    const fetchMock = vi.fn(async (_url: string, _opts: RequestInit) => new Response('{"ok":1}', { status: 201 }))
    vi.stubGlobal('fetch', fetchMock)
    expect(await fetchTransport('https://x.test/a', init)).toEqual({ status: 201, text: '{"ok":1}' })
    expect(fetchMock).toHaveBeenCalledWith('https://x.test/a', expect.objectContaining({ method: 'POST', headers: init.headers, body: '{}' }))
  })

  it('超时算 timeout', async () => {
    vi.stubGlobal('fetch', (_url: string, opts: RequestInit) =>
      new Promise((_resolve, reject) => {
        opts.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')))
      }),
    )
    await expect(fetchTransport('https://x.test/a', { ...init, timeoutMs: 20 })).rejects.toMatchObject({ kind: 'timeout' })
  })

  it('连不上算 network', async () => {
    vi.stubGlobal('fetch', async () => {
      throw new TypeError('Failed to fetch')
    })
    const e = await fetchTransport('https://x.test/a', init).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(TransportError)
    expect((e as TransportError).kind).toBe('network')
  })
})
