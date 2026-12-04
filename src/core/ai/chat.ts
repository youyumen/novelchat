/** AI 接口的设置（设置页填的） */
export interface AiSettings {
  baseUrl: string
  apiKey: string
  model: string
}

/** 默认填好 DeepSeek 的地址和模型，只需要填 Key（需求 AI-01） */
export const DEFAULT_AI: AiSettings = { baseUrl: 'https://api.deepseek.com', apiKey: '', model: 'deepseek-chat' }

export interface ChatMessage {
  role: 'system' | 'user'
  content: string
}

/** 调 AI 失败的原因，每种怎么处理见计划 2 Task 4 的表 */
export type AiErrorKind =
  | 'noKey'
  | 'network'
  | 'timeout'
  | 'auth'
  | 'balance'
  | 'rateLimit'
  | 'server'
  | 'rejected'
  | 'badResponse'
  | 'truncated'
  | 'internal'
  /** request() 被取消了（换了一本书、章节没了），不是出错 */
  | 'cancelled'

export interface AiError {
  kind: AiErrorKind
  /** 对方给的说明，或者异常的文字 */
  message?: string
}

export type ChatResult = { ok: true; content: string; tokens: number } | { ok: false; error: AiError }

export interface HttpResponse {
  status: number
  text: string
}

/** 发一个 POST 请求；连不上或超时就抛 TransportError（实现在 src/platform/http.ts） */
export type Transport = (
  url: string,
  init: { headers: Record<string, string>; body: string; timeoutMs: number },
) => Promise<HttpResponse>

export class TransportError extends Error {
  readonly kind: 'network' | 'timeout'

  constructor(kind: 'network' | 'timeout', message: string) {
    super(message)
    this.name = 'TransportError'
    this.kind = kind
  }
}

/** 一批的回复可能要一两分钟 */
export const REQUEST_TIMEOUT_MS = 180_000
export const PROBE_TIMEOUT_MS = 30_000
/** 测试连接、判断请求为什么被拒时用的小请求 */
export const PROBE_MESSAGES: ChatMessage[] = [{ role: 'user', content: '只回复两个字：好的' }]

const fail = (kind: AiErrorKind, message?: string): ChatResult => ({
  ok: false,
  error: message === undefined ? { kind } : { kind, message },
})

export function chatUrl(baseUrl: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/chat/completions`
}

/** 调一次 AI（OpenAI 兼容的 /chat/completions，不用流式） */
export async function callChat(
  ai: AiSettings,
  messages: ChatMessage[],
  transport: Transport,
  timeoutMs = REQUEST_TIMEOUT_MS,
): Promise<ChatResult> {
  const apiKey = ai.apiKey.trim()
  if (apiKey === '') return fail('noKey')
  let res: HttpResponse
  try {
    res = await transport(chatUrl(ai.baseUrl), {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify({ model: ai.model.trim(), messages, temperature: 0.2, stream: false }),
      timeoutMs,
    })
  } catch (e) {
    return fail(e instanceof TransportError ? e.kind : 'network', e instanceof Error ? e.message : String(e))
  }
  return readChatResponse(res)
}

/** 测试连接（需求 AI-01）：发一个很小的请求，能拿到回复就算通 */
export async function testConnection(ai: AiSettings, transport: Transport): Promise<ChatResult> {
  const r = await callChat(ai, PROBE_MESSAGES, transport, PROBE_TIMEOUT_MS)
  return !r.ok && r.error.kind === 'truncated' ? { ok: true, content: '', tokens: 0 } : r
}

/** 读接口的返回：按状态码分出原因，正常时取出回复文字和用量 */
export function readChatResponse(res: HttpResponse): ChatResult {
  if (res.status === 401 || res.status === 403) return fail('auth', errorText(res.text))
  if (res.status === 402) return fail('balance', errorText(res.text))
  if (res.status === 429) return fail('rateLimit', errorText(res.text))
  if (res.status >= 500) return fail('server', errorText(res.text))
  if (res.status < 200 || res.status >= 300) return fail('rejected', errorText(res.text))

  let data: unknown
  try {
    data = JSON.parse(res.text)
  } catch {
    return fail('badResponse', res.text.slice(0, 200))
  }
  const body = data as { choices?: { message?: { content?: unknown }; finish_reason?: unknown }[]; usage?: { total_tokens?: unknown } } | null
  const choice = body?.choices?.[0]
  const content = choice?.message?.content
  if (typeof content !== 'string') return fail('badResponse', res.text.slice(0, 200))
  if (choice?.finish_reason === 'length') return fail('truncated')
  const tokens = body?.usage?.total_tokens
  return { ok: true, content, tokens: typeof tokens === 'number' ? tokens : 0 }
}

/** 对方给的错误说明：优先取 JSON 里的 error.message */
function errorText(text: string): string {
  try {
    const message = (JSON.parse(text) as { error?: { message?: unknown } } | null)?.error?.message
    if (typeof message === 'string') return message
  } catch {
    // 不是 JSON，用原文
  }
  return text.slice(0, 200)
}
