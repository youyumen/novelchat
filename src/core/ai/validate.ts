import type { Unit } from '../model'
import type { AiMessage, AiResult } from './protocol'

/** 整句删掉的、一句里面连着删掉的字，都不能超过这个字数 */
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

/** 放进了某条消息的句子 */
export function usedIds(result: AiResult): Set<number> {
  return new Set(result.messages.flatMap((m) => m.u))
}

/** AI 当成对白的引号里的话。只引用一个词的引号（他说这叫「正义」）不是对白，旁边的字不是提示语，不能删 */
export function dialogueIds(result: AiResult): Set<number> {
  return new Set(result.messages.filter((m) => m.k === 'd').flatMap((m) => m.u))
}

/** 以冒号结尾：引出下一段的话（"所以我主动开口："） */
const LEAD_IN = /[：:]\s*$/

/**
 * 没放进任何消息的句子能不能整句删掉：能删返回 null，不能删返回原因。
 * 能删的只有：只有标点的（比如 ＊＊＊，删掉不丢内容）；不超过 15 字的提示语，也就是
 * 和 AI 当成对白的话在同一段里紧挨着（"陈默说"），或者是一段的最后一句、以冒号结尾、下一段开头就是对白（"所以我主动开口："单独一行）。
 */
export function dropProblem(unit: Unit, byId: Map<number, Unit>, dialogue: Set<number>): string | null {
  if (unit.quoted) return `第 ${unit.id} 句是引号里的话，被删掉了`
  if (stripPunct(unit.text) === '') return null
  if (stripPunct(unit.text).length > MAX_DELETE) return `第 ${unit.id} 句太长，不能整句删掉`
  const isDialogue = (n: Unit | undefined): n is Unit => n !== undefined && n.quoted && dialogue.has(n.id)
  const prev = byId.get(unit.id - 1)
  const next = byId.get(unit.id + 1)
  const sameParaTag = [prev, next].some((n) => isDialogue(n) && n.para === unit.para)
  const leadIn = isDialogue(next) && next.para !== unit.para && LEAD_IN.test(unit.text)
  return sameParaTag || leadIn ? null : `第 ${unit.id} 句不挨着对白，不能整句删掉`
}

const ascending = (ids: number[]) => ids.every((id, i) => i === 0 || id > ids[i - 1]!)

/** 用了同一句的几条消息（一句拆给几条）放在一组，一起检查文字。消息要已经按编号排好 */
export function clusters(messages: AiMessage[]): AiMessage[][] {
  const groups: AiMessage[][] = []
  let max = -Infinity
  for (const m of messages) {
    if (m.u[0]! <= max) groups[groups.length - 1]!.push(m)
    else groups.push([m])
    max = Math.max(max, ...m.u)
  }
  return groups
}

/** 改过的文字是不是只删不加（一处最多 15 字）、引号里的话有没有动过；没问题返回 null，有问题返回原因。编号要都存在、排好 */
export function textProblem(byId: Map<number, Unit>, messages: AiMessage[]): string | null {
  const textOf = (ids: number[]) => ids.map((id) => byId.get(id)!.text).join('')
  for (const [i, m] of messages.entries()) {
    if (m.t !== undefined && stripPunct(m.t) === '' && stripPunct(textOf(m.u)) !== '') return `第 ${i + 1} 条改得只剩标点了`
  }
  for (const group of clusters(messages)) {
    const ids = [...new Set(group.flatMap((m) => m.u))].sort((a, b) => a - b)
    const where = `第 ${ids.join('、')} 句`
    const original = stripPunct(textOf(ids))
    const kept = stripPunct(group.map((m) => m.t ?? textOf(m.u)).join(''))
    const runs = deletionRuns(original, kept)
    if (runs === null) return `${where}的文字被加了字或换了字`
    if (runs.some((r) => r > MAX_DELETE)) return `${where}一处删掉了超过 ${MAX_DELETE} 个字`

    // 引号里的字一个都不能删（只能改标点）：按顺序在保留下来的文字里找到每句引号里的话
    let from = 0
    for (const id of ids) {
      const unit = byId.get(id)!
      if (!unit.quoted) continue
      const quote = stripPunct(unit.text)
      const found = kept.indexOf(quote, from)
      if (found === -1) return `第 ${id} 句是引号里的话，不能删字`
      from = found + quote.length
    }
  }

  return null
}

/**
 * 检查一批 AI 返回（设计文档 6.4"程序检查"）。
 * units：这一批要输出的句子（不含参考的）；knownNames：已有人物的名字和别名（不含旁白）。
 */
export function validateResult(units: Unit[], result: AiResult, knownNames: string[]): ValidateResult {
  const fail = (reason: string): ValidateResult => ({ ok: false, reason })
  const byId = new Map(units.map((u) => [u.id, u]))

  // 1. 编号
  let prevMax = -Infinity
  for (const [i, m] of result.messages.entries()) {
    const where = `第 ${i + 1} 条`
    const missing = m.u.find((id) => !byId.has(id))
    if (missing !== undefined) return fail(`${where}用了不存在的编号 ${missing}`)
    if (!ascending(m.u)) return fail(`${where}的编号没有从小到大`)
    if (m.u[0]! < prevMax) return fail(`${where}的顺序不对`)
    prevMax = m.u[m.u.length - 1]!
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

  // 3. 整句删掉的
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
