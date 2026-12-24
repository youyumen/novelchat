import type { Unit } from '../model'
import type { AiMessage, AiResult } from './protocol'

/** 整块删掉的小块、一块里面连着删掉的字，都不能超过这个字数 */
export const MAX_DELETE = 15

export type ValidateResult = { ok: true } | { ok: false; reason: string }

/** 去掉标点、符号和空白，AI 调整标点不算改字 */
export function stripPunct(s: string): string {
  return s.replace(/[\p{P}\p{S}\p{Z}\s]/gu, '')
}

/**
 * kept 能从 original 里按顺序删字得到时，返回每处连着删掉的字数；否则返回 null。
 * 从左往右贪心匹配。
 */
export function deletionRuns(original: string, kept: string): number[] | null {
  const runs: number[] = []
  let j = 0
  let run = 0
  for (let i = 0; i < original.length; i++) {
    if (j < kept.length && original[i] === kept[j]) {
      j++
      if (run > 0) runs.push(run)
      run = 0
    } else {
      run++
    }
  }
  if (run > 0) runs.push(run)
  return j === kept.length ? runs : null
}

/** 放进了某条消息（u 或 a）的小块 */
export function usedIds(result: AiResult): Set<number> {
  return new Set(result.messages.flatMap((m) => [...m.u, ...(m.a ?? [])]))
}

/** AI 当成对白的引号块。只引用一个词的引号（他说这叫「正义」）不是对白，旁边的字不是提示语，不能删 */
export function dialogueIds(result: AiResult): Set<number> {
  return new Set(result.messages.filter((m) => m.k === 'd').flatMap((m) => m.u))
}

/** 以冒号结尾：引出下一段的话（"所以我主动开口："） */
const LEAD_IN = /[：:]\s*$/

/**
 * 没放进任何消息的小块能不能整块删掉：能删返回 null，不能删返回原因。
 * 能删的只有：只有标点的小块（比如 ＊＊＊，删掉不丢内容）；不超过 15 字的提示语，也就是
 * 和 AI 当成对白的引号块在同一段里紧挨着（"陈默说"），或者是一段的最后一块、以冒号结尾、下一段开头就是对白（"所以我主动开口："单独一行）。
 */
export function dropProblem(unit: Unit, byId: Map<number, Unit>, dialogue: Set<number>): string | null {
  if (unit.quoted) return `对白小块 ${unit.id} 被删掉了`
  if (stripPunct(unit.text) === '') return null
  if (stripPunct(unit.text).length > MAX_DELETE) return `小块 ${unit.id} 太长，不能整块删掉`
  const isDialogue = (n: Unit | undefined): n is Unit => n !== undefined && n.quoted && dialogue.has(n.id)
  const prev = byId.get(unit.id - 1)
  const next = byId.get(unit.id + 1)
  const sameParaTag = [prev, next].some((n) => isDialogue(n) && n.para === unit.para)
  const leadIn = isDialogue(next) && next.para !== unit.para && LEAD_IN.test(unit.text)
  return sameParaTag || leadIn ? null : `小块 ${unit.id} 不挨着对白，不能整块删掉`
}

interface Piece {
  msgIndex: number
  ids: number[]
  /** 改过的文字；undefined = 用这些小块的原文 */
  text: string | undefined
}

const ascending = (ids: number[]) => ids.every((id, i) => i === 0 || id > ids[i - 1]!)

/** 改过的文字是不是只删不加（一处最多 15 字）、引号里的话有没有动过；没问题返回 null，有问题返回原因。小块编号要都存在 */
export function textProblem(byId: Map<number, Unit>, messages: AiMessage[]): string | null {
  const pieces: Piece[] = []
  messages.forEach((m, i) => {
    pieces.push({ msgIndex: i, ids: m.u, text: m.t })
    if (m.a !== undefined) pieces.push({ msgIndex: i, ids: m.a, text: m.at })
  })
  const textOf = (ids: number[]) => ids.map((id) => byId.get(id)!.text).join('')
  for (const p of pieces) {
    if (p.text !== undefined && stripPunct(p.text) === '' && stripPunct(textOf(p.ids)) !== '') {
      return `第 ${p.msgIndex + 1} 条改得只剩标点了`
    }
  }
  const parent = new Map<number, number>()
  const find = (x: number): number => {
    const p = parent.get(x)
    if (p === undefined || p === x) return x
    const root = find(p)
    parent.set(x, root)
    return root
  }
  for (const p of pieces) {
    for (const id of p.ids.slice(1)) {
      const a = find(p.ids[0]!)
      const b = find(id)
      if (a !== b) parent.set(a, b)
    }
  }
  const groups = new Map<number, Piece[]>()
  for (const p of pieces) {
    const root = find(p.ids[0]!)
    groups.set(root, [...(groups.get(root) ?? []), p])
  }
  for (const group of groups.values()) {
    const ids = [...new Set(group.flatMap((p) => p.ids))].sort((a, b) => a - b)
    group.sort((a, b) => a.msgIndex - b.msgIndex || a.ids[0]! - b.ids[0]!)
    const original = stripPunct(textOf(ids))
    const kept = stripPunct(group.map((p) => p.text ?? textOf(p.ids)).join(''))
    const runs = deletionRuns(original, kept)
    if (runs === null) return `小块 ${ids.join('、')} 的文字被加了字或换了字`
    if (runs.some((r) => r > MAX_DELETE)) return `小块 ${ids.join('、')} 一处删掉了超过 ${MAX_DELETE} 个字`

    // 引号里的字一个都不能删（只能改标点）：按顺序在保留下来的文字里找到每个引号块
    let from = 0
    for (const id of ids) {
      const unit = byId.get(id)!
      if (!unit.quoted) continue
      const quote = stripPunct(unit.text)
      const found = kept.indexOf(quote, from)
      if (found === -1) return `小块 ${id} 是引号里的话，不能删字`
      from = found + quote.length
    }
  }

  return null
}

/**
 * 检查一批 AI 返回（设计文档 6.4"程序检查"）。
 * units：这一批要输出的小块（不含参考块）；knownNames：已有人物的名字和别名（不含旁白）。
 */
export function validateResult(units: Unit[], result: AiResult, knownNames: string[]): ValidateResult {
  const fail = (reason: string): ValidateResult => ({ ok: false, reason })
  const byId = new Map(units.map((u) => [u.id, u]))

  // 1. 编号
  let prevMax = -Infinity
  for (const [i, m] of result.messages.entries()) {
    const where = `第 ${i + 1} 条`
    const refs = [...m.u, ...(m.a ?? [])]
    const missing = refs.find((id) => !byId.has(id))
    if (missing !== undefined) return fail(`${where}用了不存在的小块 ${missing}`)
    if (!ascending(m.u) || (m.a !== undefined && !ascending(m.a))) return fail(`${where}的小块编号没有从小到大`)
    if (m.a !== undefined && m.a.some((id) => m.u.includes(id))) return fail(`${where}的对白和动作用了同一个小块`)
    if (Math.min(...refs) < prevMax) return fail(`${where}的顺序不对`)
    prevMax = Math.max(...refs)
  }

  // 2. 说话人
  const names = new Set(knownNames)
  for (const c of result.characters) {
    names.add(c.name)
    for (const alias of c.aliases) names.add(alias)
  }
  for (const [i, m] of result.messages.entries()) {
    if (m.s !== undefined && !names.has(m.s)) return fail(`第 ${i + 1} 条的说话人"${m.s}"不在人物表里`)
  }

  // 3. 整块删掉的小块
  const used = usedIds(result)
  const dialogue = dialogueIds(result)
  for (const u of units) {
    if (used.has(u.id)) continue
    const problem = dropProblem(u, byId, dialogue)
    if (problem !== null) return fail(problem)
  }

  // 4. 文字只删不加
  const problem = textProblem(byId, result.messages)
  return problem === null ? { ok: true } : fail(problem)
}
