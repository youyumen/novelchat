import { describe, expect, it } from 'vitest'
import {
  callChat,
  chatUrl,
  readChatResponse,
  testConnection,
  TransportError,
  type HttpResponse,
  type Transport,
} from '../../src/core/ai/chat'

const ai = { baseUrl: 'https://api.deepseek.com', apiKey: ' sk-test ', model: 'deepseek-chat' }
const completion = (content: string, finish = 'stop') =>
  JSON.stringify({ choices: [{ message: { content }, finish_reason: finish }], usage: { total_tokens: 42 } })
const replyWith = (status: number, text: string): Transport => async () => ({ status, text })

describe('chatUrl', () => {
  it('去掉末尾的斜杠，接上 /chat/completions', () => {
    expect(chatUrl('https://api.deepseek.com')).toBe('https://api.deepseek.com/chat/completions')
    expect(chatUrl(' https://api.openai.com/v1/ ')).toBe('https://api.openai.com/v1/chat/completions')
  })
})

describe('callChat', () => {
  it('按 OpenAI 格式发请求，拿到回复和用量', async () => {
    const sent: ({ url: string } & Parameters<Transport>[1])[] = []
    const transport: Transport = async (url, init) => {
      sent.push({ url, ...init })
      return { status: 200, text: completion('好的') }
    }
    expect(await callChat(ai, [{ role: 'user', content: '你好' }], transport)).toEqual({
      ok: true,
      content: '好的',
      tokens: 42,
      usage: { hit: 0, miss: 0, output: 0, total: 42 },
    })
    expect(sent[0]!.url).toBe('https://api.deepseek.com/chat/completions')
    expect(sent[0]!.headers.Authorization).toBe('Bearer sk-test')
    expect(JSON.parse(sent[0]!.body!)).toEqual({
      model: 'deepseek-chat',
      messages: [{ role: 'user', content: '你好' }],
      temperature: 0.2,
      stream: false,
      thinking: { type: 'disabled' },
    })
    expect(sent[0]!.timeoutMs).toBe(180_000)
  })

  it('只对 DeepSeek 关掉思考，别家不带这个参数', async () => {
    const bodies: Record<string, unknown>[] = []
    const transport: Transport = async (_url, init) => {
      bodies.push(JSON.parse(init.body!) as Record<string, unknown>)
      return { status: 200, text: completion('好的') }
    }
    const say = [{ role: 'user' as const, content: '你好' }]
    await callChat({ ...ai, baseUrl: ' https://api.deepseek.com/v1/ ' }, say, transport)
    await callChat({ ...ai, baseUrl: 'https://api.openai.com/v1' }, say, transport)
    await callChat({ ...ai, baseUrl: 'https://deepseek.example.com' }, say, transport)
    await callChat({ ...ai, baseUrl: '不是网址' }, say, transport)
    expect(bodies.map((b) => b.thinking)).toEqual([{ type: 'disabled' }, undefined, undefined, undefined])
  })

  it('没填 Key 时不发请求', async () => {
    let called = false
    const transport: Transport = async () => {
      called = true
      return { status: 200, text: '' }
    }
    expect(await callChat({ ...ai, apiKey: '  ' }, [], transport)).toEqual({ ok: false, error: { kind: 'noKey' } })
    expect(called).toBe(false)
  })

  it('连不上、超时、其他异常', async () => {
    const kindOf = async (transport: Transport) => {
      const r = await callChat(ai, [], transport)
      return r.ok ? 'ok' : r.error.kind
    }
    expect(await kindOf(async () => { throw new TransportError('network', 'Failed to fetch') })).toBe('network')
    expect(await kindOf(async () => { throw new TransportError('timeout', 'aborted') })).toBe('timeout')
    expect(await kindOf(async () => { throw new Error('奇怪的错误') })).toBe('network')
  })

  it('连不上时的原因只写错误的说明，不重复写 "TransportError:"', async () => {
    const transport: Transport = async () => {
      throw new TransportError('network', 'TypeError: Failed to fetch')
    }
    expect(await callChat(ai, [], transport)).toEqual({ ok: false, error: { kind: 'network', message: 'TypeError: Failed to fetch' } })
  })
})

describe('readChatResponse', () => {
  const kind = (res: HttpResponse) => {
    const r = readChatResponse(res)
    return r.ok ? 'ok' : r.error.kind
  }

  it('按状态码分出原因', () => {
    const cases: [number, string][] = [
      [401, 'auth'], [403, 'auth'], [402, 'balance'], [429, 'rateLimit'],
      [500, 'server'], [503, 'server'], [400, 'rejected'], [404, 'rejected'], [422, 'rejected'],
    ]
    for (const [status, expected] of cases) expect(kind({ status, text: '' })).toBe(expected)
  })

  it('被拒时带上对方给的说明', () => {
    const text = JSON.stringify({ error: { message: 'Model Not Exist' } })
    expect(readChatResponse({ status: 400, text })).toEqual({ ok: false, error: { kind: 'rejected', message: 'Model Not Exist' } })
  })

  it('返回的不是正常结果', () => {
    expect(kind({ status: 200, text: '<html>' })).toBe('badResponse')
    expect(kind({ status: 200, text: '{"choices":[]}' })).toBe('badResponse')
  })

  it('回复太长被截断', () => {
    expect(kind({ status: 200, text: completion('{"mess', 'length') })).toBe('truncated')
  })

  it('没有用量就记 0', () => {
    const text = JSON.stringify({ choices: [{ message: { content: '好' } }] })
    expect(readChatResponse({ status: 200, text })).toEqual({ ok: true, content: '好', tokens: 0, usage: { hit: 0, miss: 0, output: 0, total: 0 } })
  })

  it('读出 DeepSeek 的用量（缓存命中、没命中、输出分开）和实际用的模型', () => {
    const text = JSON.stringify({
      model: 'deepseek-flash',
      choices: [{ message: { content: '好' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120, prompt_cache_hit_tokens: 64, prompt_cache_miss_tokens: 36 },
    })
    expect(readChatResponse({ status: 200, text })).toEqual({
      ok: true,
      content: '好',
      tokens: 120,
      usage: { hit: 64, miss: 36, output: 20, total: 120 },
      model: 'deepseek-flash',
    })
  })

  it('别家接口（OpenAI 格式）：命中缓存的从 prompt_tokens_details 里取，其余算没命中', () => {
    const text = JSON.stringify({
      choices: [{ message: { content: '好' } }],
      usage: { prompt_tokens: 50, completion_tokens: 10, total_tokens: 60, prompt_tokens_details: { cached_tokens: 20 } },
    })
    const r = readChatResponse({ status: 200, text })
    expect(r.ok && r.usage).toEqual({ hit: 20, miss: 30, output: 10, total: 60 })
  })
})

describe('testConnection', () => {
  it('能拿到回复就算通；被截断也算通；Key 不对就说出原因', async () => {
    expect((await testConnection(ai, replyWith(200, completion('好的')))).ok).toBe(true)
    expect((await testConnection(ai, replyWith(200, completion('好', 'length')))).ok).toBe(true)
    expect(await testConnection(ai, replyWith(401, ''))).toEqual({ ok: false, error: { kind: 'auth', message: '' } })
  })
})
