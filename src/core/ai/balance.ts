import { errorText, TransportError, type AiError, type AiErrorKind, type AiSettings, type HttpResponse, type Transport } from './chat'

/** 查余额等多久 */
export const BALANCE_TIMEOUT_MS = 15_000

/** 余额：amount 是对方给的文字（比如 "49.74"），currency 是 CNY 或 USD */
export type BalanceResult = { ok: true; amount: string; currency: string } | { ok: false; error: AiError }

const fail = (kind: AiErrorKind, message?: string): BalanceResult => ({
  ok: false,
  error: message === undefined ? { kind } : { kind, message },
})

export function balanceUrl(baseUrl: string): string {
  return `${baseUrl.trim().replace(/\/+$/, '')}/user/balance`
}

/** 查 AI 余额（计划 7，钱包里的"零钱"）：GET /user/balance，只有 DeepSeek 有这个接口 */
export async function fetchBalance(ai: AiSettings, transport: Transport): Promise<BalanceResult> {
  const apiKey = ai.apiKey.trim()
  if (apiKey === '') return fail('noKey')
  let res: HttpResponse
  try {
    res = await transport(balanceUrl(ai.baseUrl), {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${apiKey}` },
      timeoutMs: BALANCE_TIMEOUT_MS,
    })
  } catch (e) {
    return fail(e instanceof TransportError ? e.kind : 'network', e instanceof Error ? e.message : String(e))
  }
  return readBalance(res)
}

/** 读余额接口的返回：有人民币就取人民币那一条，没有就取第一条 */
export function readBalance(res: HttpResponse): BalanceResult {
  if (res.status === 401 || res.status === 403) return fail('auth', errorText(res.text))
  if (res.status === 429) return fail('rateLimit', errorText(res.text))
  if (res.status >= 500) return fail('server', errorText(res.text))
  if (res.status < 200 || res.status >= 300) return fail('rejected', errorText(res.text))
  let data: unknown
  try {
    data = JSON.parse(res.text)
  } catch {
    return fail('badResponse', res.text.slice(0, 200))
  }
  const infos = (data as { balance_infos?: unknown } | null)?.balance_infos
  const list = Array.isArray(infos)
    ? infos.filter((i): i is { currency: string; total_balance: string } => typeof i?.currency === 'string' && typeof i?.total_balance === 'string')
    : []
  const pick = list.find((i) => i.currency === 'CNY') ?? list[0]
  if (!pick) return fail('badResponse', res.text.slice(0, 200))
  return { ok: true, amount: pick.total_balance, currency: pick.currency }
}
