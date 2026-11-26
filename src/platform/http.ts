import { TransportError, type Transport } from '../core/ai/chat'

/** 用 fetch 发 POST；超过 timeoutMs 就中止（安卓上 CapacitorHttp 会接管 fetch，不受跨域限制） */
export const fetchTransport: Transport = async (url, { headers, body, timeoutMs }) => {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  try {
    const res = await fetch(url, { method: 'POST', headers, body, signal: controller.signal })
    return { status: res.status, text: await res.text() }
  } catch (e) {
    throw new TransportError(controller.signal.aborted ? 'timeout' : 'network', String(e))
  } finally {
    clearTimeout(timer)
  }
}
