import type { Unit } from '../model'
import type { AiMessage, AiResult } from './protocol'
import { dialogueIds, dropProblem, usedIds } from './validate'

const refsOf = (m: AiMessage) => [...m.u, ...(m.a ?? [])]

/**
 * AI 漏掉的引号外小块（又不是能删的提示语），按原文补成一条旁白，放回原来的位置：
 * 不为了漏一句就整批不要、全按原文发（需求 AI-05）。
 * 引号块（对白）不补，说话人要 AI 来定；夹在某条消息用到的小块中间的（比如 u 是 [1, 3]、漏了 2）放不回去，也不补。
 * 这两种都留给检查拦下。不改传进来的 result。
 */
export function restoreMissing(units: Unit[], result: AiResult): { result: AiResult; restored: number[] } {
  const byId = new Map(units.map((u) => [u.id, u]))
  const used = usedIds(result)
  const dialogue = dialogueIds(result)
  const ranges = result.messages.map((m) => {
    const refs = refsOf(m)
    return { min: Math.min(...refs), max: Math.max(...refs) }
  })
  const missing = units.filter(
    (u) => !used.has(u.id) && !u.quoted && dropProblem(u, byId, dialogue) !== null && !ranges.some((r) => r.min < u.id && u.id < r.max),
  )
  if (missing.length === 0) return { result, restored: [] }

  const messages: AiMessage[] = []
  let next = 0
  for (const u of missing) {
    while (next < result.messages.length && ranges[next]!.max < u.id) messages.push(result.messages[next++]!)
    messages.push({ u: [u.id], k: 'n' })
  }
  messages.push(...result.messages.slice(next))
  return { result: { characters: result.characters, messages }, restored: missing.map((u) => u.id) }
}
