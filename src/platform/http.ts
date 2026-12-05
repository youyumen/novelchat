import { Capacitor, CapacitorHttp } from '@capacitor/core'
import { TransportError, type Transport } from '../core/ai/chat'

/** 网页上：用 fetch 发（默认 POST，查余额用 GET）；超过 timeoutMs 就中止 */
export const fetchTransport: Transport = async (url, { method = 'POST', headers, body, timeoutMs }) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { method, headers, body, signal: controller.signal })
    return { status: res.status, text: await res.text() }
  } catch (e) {
    throw new TransportError(controller.signal.aborted ? 'timeout' : 'network', String(e))
  } finally {
    clearTimeout(timer)
  }
}

/** CapacitorHttp.request 用到的那部分（测试里换成假的） */
export type NativeRequest = (options: {
  url: string
  method: 'GET' | 'POST'
  headers: Record<string, string>
  /** GET 时不传 */
  data?: string
  responseType: 'text'
  connectTimeout: number
  readTimeout: number
}) => Promise<{ status: number; data: unknown }>

/**
 * 安卓上：用原生的 HTTP 发（不受跨域限制）。原生那边设了连接和读取的超时，
 * 外面再套一个计时器：到时间一定按"超时"返回，不管原生那边有没有停下。
 */
export function makeNativeTransport(request: NativeRequest): Transport {
  return (url, { method = 'POST', headers, body, timeoutMs }) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new TransportError('timeout', `${timeoutMs} 毫秒没有回应`)), timeoutMs)
      const options = { url, method, headers, responseType: 'text' as const, connectTimeout: timeoutMs, readTimeout: timeoutMs }
      request(body === undefined ? options : { ...options, data: body })
        .then((res) => resolve({ status: res.status, text: typeof res.data === 'string' ? res.data : JSON.stringify(res.data) }))
        .catch((e: unknown) => reject(new TransportError('network', String(e))))
        .finally(() => clearTimeout(timer))
    })
}

/** 发 AI 请求用的：安卓 App 里走原生，浏览器里走 fetch */
export const transport: Transport = Capacitor.isNativePlatform() ? makeNativeTransport((o) => CapacitorHttp.request(o)) : fetchTransport
