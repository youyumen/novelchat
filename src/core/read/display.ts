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
