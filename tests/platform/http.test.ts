import { afterEach, describe, expect, it, vi } from 'vitest'
import { TransportError } from '../../src/core/ai/chat'
import { fetchTransport, makeNativeTransport, type NativeRequest } from '../../src/platform/http'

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

  it('GET（查余额）：不带正文', async () => {
    const fetchMock = vi.fn(async (_url: string, _opts: RequestInit) => new Response('{}', { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    await fetchTransport('https://x.test/b', { method: 'GET', headers: { Authorization: 'Bearer k' }, timeoutMs: 1000 })
    const opts = fetchMock.mock.calls[0]![1]
    expect(opts.method).toBe('GET')
    expect(opts.body).toBeUndefined()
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

describe('makeNativeTransport（安卓上用 CapacitorHttp 发 AI 请求）', () => {
  const native = { headers: { Authorization: 'Bearer x' }, body: '{"a":1}', timeoutMs: 1000 }

  it('把地址、头、正文交给 request，按文字要回来；状态和文字原样返回（4xx 也是）', async () => {
    const request = vi.fn<NativeRequest>(async () => ({ status: 401, data: '{"error":"bad key"}' }))
    const res = await makeNativeTransport(request)('https://api.example.com/chat', native)
    expect(res).toEqual({ status: 401, text: '{"error":"bad key"}' })
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        url: 'https://api.example.com/chat',
        method: 'POST',
        headers: native.headers,
        data: native.body,
        responseType: 'text',
        connectTimeout: 1000,
        readTimeout: 1000,
      }),
    )
  })

  it('GET（查余额）：method 是 GET，不传 data', async () => {
    const request = vi.fn<NativeRequest>(async () => ({ status: 200, data: '{}' }))
    await makeNativeTransport(request)('https://api.example.com/user/balance', { method: 'GET', headers: { Authorization: 'Bearer x' }, timeoutMs: 1000 })
    const options = request.mock.calls[0]![0]
    expect(options.method).toBe('GET')
    expect('data' in options).toBe(false)
  })

  it('回来的不是文字（插件自己解析成了对象）也转成文字', async () => {
    const transport = makeNativeTransport(async () => ({ status: 200, data: { ok: true } }))
    expect(await transport('u', native)).toEqual({ status: 200, text: '{"ok":true}' })
  })

  it('request 出错 → 网络错误', async () => {
    const transport = makeNativeTransport(async () => {
      throw new Error('UnknownHostException')
    })
    const e = await transport('u', native).catch((x: unknown) => x)
    expect(e).toBeInstanceOf(TransportError)
    expect((e as TransportError).kind).toBe('network')
  })

  it('超过 timeoutMs 还没回来 → 超时，就算 request 一直不回来', async () => {
    vi.useFakeTimers()
    try {
      const transport = makeNativeTransport(() => new Promise(() => {}))
      const result = transport('u', native).catch((e: unknown) => e)
      await vi.advanceTimersByTimeAsync(1000)
      expect(await result).toMatchObject({ kind: 'timeout' })
    } finally {
      vi.useRealTimers()
    }
  })
})
