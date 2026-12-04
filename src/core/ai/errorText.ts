import type { AiError, AiErrorKind } from './chat'

const TEXTS: Record<AiErrorKind, string> = {
  noKey: '还没有填 Key',
  network: '连不上网络',
  timeout: 'AI 很久没有回复',
  auth: 'Key 不对',
  balance: '余额不足',
  rateLimit: '请求太频繁，等一会儿再试',
  server: 'AI 服务出错了',
  rejected: '请求被拒绝（模型名可能写错了）',
  badResponse: 'AI 回复的格式不对',
  truncated: 'AI 的回复被截断了',
  internal: '程序出错了',
  cancelled: '已取消',
}

/** 连不上 AI 的原因写成中文（设置页、测试连接用）；对方给了说明就附在括号里 */
export function aiErrorText(error: AiError): string {
  const text = TEXTS[error.kind]
  return error.message ? `${text}（${error.message}）` : text
}
