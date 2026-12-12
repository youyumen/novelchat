/** AI 接口的设置（设置页填的） */
export interface AiSettings {
  baseUrl: string
  apiKey: string
  model: string
}

/**
 * 默认填好 DeepSeek 的地址和模型，只需要填 Key（需求 AI-01）。
 * 2026-12 起 DeepSeek 的模型列表里是 deepseek-flash；旧名字 deepseek-chat 还能用，存着旧名字的不改。
 */
export const DEFAULT_AI: AiSettings = { baseUrl: 'https://api.deepseek.com', apiKey: '', model: 'deepseek-flash' }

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

/** 一次请求用了多少 token：缓存命中的输入、没命中的输入、输出、总数（计划 7 记账用） */
export interface TokenUsage {
  hit: number
  miss: number
  output: number
  total: number
}

/** tokens = usage.total；usage、model 是计划 7 加的（测试里的假回复可以不带） */
export type ChatResult =
  | { ok: true; content: string; tokens: number; usage?: TokenUsage; model?: string }
  | { ok: false; error: AiError }

export interface HttpResponse {
  status: number
  text: string
}

/** 发一个请求（不写 method 就是 POST；GET 不带正文）；连不上或超时就抛 TransportError（实现在 src/platform/http.ts） */
export type Transport = (
  url: string,
  init: { method?: 'GET' | 'POST'; headers: Record<string, string>; body?: string; timeoutMs: number },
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

/**
 * DeepSeek 的 deepseek-flash 默认先"思考"再回答：一批多花三四倍 token、多等一分钟左右
 * （2026-12-12 实测），不思考时引号里的对白分得一样，所以关掉。别家接口可能不认这个参数，不发。
 */
function thinkingOff(baseUrl: string): { thinking?: { type: 'disabled' } } {
  let host: string
  try {
    host = new URL(baseUrl.trim()).hostname
  } catch {
    return {}
  }
  return host === 'deepseek.com' || host.endsWith('.deepseek.com') ? { thinking: { type: 'disabled' } } : {}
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
      body: JSON.stringify({ model: ai.model.trim(), messages, temperature: 0.2, stream: false, ...thinkingOff(ai.baseUrl) }),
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
  const body = data as { model?: unknown; choices?: { message?: { content?: unknown }; finish_reason?: unknown }[]; usage?: unknown } | null
  const choice = body?.choices?.[0]
  const content = choice?.message?.content
  if (typeof content !== 'string') return fail('badResponse', res.text.slice(0, 200))
  if (choice?.finish_reason === 'length') return fail('truncated')
  const usage = readUsage(body?.usage)
  const result: ChatResult = { ok: true, content, tokens: usage.total, usage }
  if (typeof body?.model === 'string') result.model = body.model
  return result
}

/**
 * 读回复里的 usage。DeepSeek 直接给 prompt_cache_hit_tokens / prompt_cache_miss_tokens；
 * OpenAI 格式的接口给 prompt_tokens_details.cached_tokens，剩下的输入算没命中。没有就记 0。
 */
function readUsage(raw: unknown): TokenUsage {
  const u = (raw ?? {}) as Record<string, unknown>
  const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined)
  const details = (u.prompt_tokens_details ?? {}) as Record<string, unknown>
  const hit = num(u.prompt_cache_hit_tokens) ?? num(details.cached_tokens) ?? 0
  const miss = num(u.prompt_cache_miss_tokens) ?? Math.max(0, (num(u.prompt_tokens) ?? 0) - hit)
  const output = num(u.completion_tokens) ?? 0
  return { hit, miss, output, total: num(u.total_tokens) ?? 0 }
}

/** 对方给的错误说明：优先取 JSON 里的 error.message */
export function errorText(text: string): string {
  try {
    const message = (JSON.parse(text) as { error?: { message?: unknown } } | null)?.error?.message
    if (typeof message === 'string') return message
  } catch {
    // 不是 JSON，用原文
  }
  return text.slice(0, 200)
}
