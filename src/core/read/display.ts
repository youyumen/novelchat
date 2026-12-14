/** 括号里的文字去掉末尾的句号（设计文档第 5 节） */
const trimStop = (s: string): string => s.trim().replace(/[。.]+$/u, '')

/** 原文已经带了一对括号的，先去掉，免得变成两层 */
const unwrapParens = (s: string): string => {
  const t = s.trim()
  return /^[（(].*[）)]$/su.test(t) ? t.slice(1, -1) : t
}

/**
 * 气泡里显示的文字（设计文档第 5 节"括号"）：括号消息整条放在括号里，比如 `（叹了口气，没再说话）`；
 * 对白后面附的动作写成 `对白（动作）`；括号里去掉末尾的句号。其他照原样。
 */
export function bubbleText(m: { kind: string; text: string; action?: string }): string {
  if (m.kind === 'action') return `（${trimStop(unwrapParens(m.text))}）`
  if (m.kind === 'dialogue' && m.action) return `${m.text}（${trimStop(unwrapParens(m.action))}）`
  return m.text
}

/**
 * 查找聊天记录里把关键字标出来（2026-12-14）：把文字切成一段段，hit 的那段是关键字（英文不分大小写，标出原文的写法）。
 * 关键字是空的就整段不标
 */
export function highlightParts(text: string, keyword: string): { text: string; hit: boolean }[] {
  const word = keyword.trim().toLowerCase()
  if (word === '') return [{ text, hit: false }]
  const lower = text.toLowerCase()
  const parts: { text: string; hit: boolean }[] = []
  let at = 0
  for (let i = lower.indexOf(word); i !== -1; i = lower.indexOf(word, at)) {
    if (i > at) parts.push({ text: text.slice(at, i), hit: false })
    parts.push({ text: text.slice(i, i + word.length), hit: true })
    at = i + word.length
  }
  if (at < text.length) parts.push({ text: text.slice(at), hit: false })
  return parts
}

/** 文件大小，照微信文件列表写："512B""286.5KB""1.2MB"（一位小数，末尾的 .0 去掉） */
export function formatFileSize(bytes: number): string {
  const one = (n: number) => String(Math.round(n * 10) / 10)
  if (bytes < 1024) return `${bytes}B`
  if (bytes < 1024 * 1024) return `${one(bytes / 1024)}KB`
  return `${one(bytes / 1024 / 1024)}MB`
}

/** 文件列表按月分组的组名：同年同月"这个月"，否则"2026年11月" */
export function formatMonthLabel(time: number, now: number): string {
  const d = new Date(time)
  const today = new Date(now)
  if (d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth()) return '这个月'
  return `${d.getFullYear()}年${d.getMonth() + 1}月`
}
