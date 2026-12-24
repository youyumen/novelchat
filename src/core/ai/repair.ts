import type { Unit } from '../model'
import { groupByPara } from '../parse/units'
import { PROTAGONIST } from './prompt'
import type { AiMessage, AiResult } from './protocol'
import { dialogueIds, dropProblem, stripPunct, textProblem, usedIds, validateResult } from './validate'

/** 不是名字：AI 拿它们当说话人时不能加成新人物 */
const NOT_NAMES = new Set(['你', '他', '她', '它', '我们', '你们', '他们', '她们', '大家', '众人', '所有人', '某人', '有人', '旁白', '小助手', '未知', '无', '?', '？'])

const refsOf = (m: AiMessage) => [...m.u, ...(m.a ?? [])]
const minOf = (m: AiMessage) => Math.min(...refsOf(m))
const maxOf = (m: AiMessage) => Math.max(...refsOf(m))
const narrate = (u: number[]): AiMessage => ({ u, k: 'n' })
/** 去掉改过的文字，用原文 */
const withoutText = ({ t: _t, ...m }: AiMessage): AiMessage => m
const withoutActionText = ({ at: _at, ...m }: AiMessage): AiMessage => m

/** 一组小块按段落原样发成旁白 */
export function rawMessages(units: Unit[]): AiMessage[] {
  return groupByPara(units).map((para) => narrate(para.map((u) => u.id)))
}

/** 编号：去掉不存在的、重复的，从小到大排好；一个都不剩返回 null */
function fixIds(m: AiMessage, byId: Map<number, Unit>): AiMessage | null {
  const tidy = (ids: number[]) => [...new Set(ids)].filter((id) => byId.has(id)).sort((a, b) => a - b)
  const u = tidy(m.u)
  if (u.length === 0) return null
  const { a, at, ...rest } = m
  const actions = tidy(a ?? []).filter((id) => !u.includes(id))
  if (actions.length === 0) return { ...rest, u }
  return { ...rest, u, a: actions, ...(at === undefined ? {} : { at }) }
}

/** 顺序：留下用到小块最多的、从前往后排好的那些消息，别的不要（它们的小块按漏掉的补） */
function keepOrdered(messages: AiMessage[]): AiMessage[] {
  const best: { size: number; prev: number }[] = []
  let last = -1
  messages.forEach((m, i) => {
    let size = 0
    let prev = -1
    for (let j = 0; j < i; j++) {
      if (maxOf(messages[j]!) <= minOf(m) && best[j]!.size > size) {
        size = best[j]!.size
        prev = j
      }
    }
    best.push({ size: size + refsOf(m).length, prev })
    if (last === -1 || best[i]!.size > best[last]!.size) last = i
  })
  const kept: AiMessage[] = []
  for (let i = last; i !== -1; i = best[i]!.prev) kept.unshift(messages[i]!)
  return kept
}

/** 用了同一个小块的几条消息（一块拆给几条）放在一组，一起检查文字 */
function clusters(messages: AiMessage[]): AiMessage[][] {
  const groups: AiMessage[][] = []
  for (const m of messages) {
    const last: AiMessage[] | undefined = groups[groups.length - 1]
    if (last && Math.max(...last.map(maxOf)) >= minOf(m)) last.push(m)
    else groups.push([m])
  }
  return groups
}

/** 文字没通过检查的一条消息，从改得最少的开始，依次试这几种改法 */
function rewrites(m: AiMessage, byId: Map<number, Unit>, isFree: (id: number) => boolean): AiMessage[] {
  const options: AiMessage[] = []
  // 文字写对了、编号漏写了：补上同一段里紧挨着的、没人用的小块
  if (m.t !== undefined && m.a === undefined) {
    const samePara = (id: number) => isFree(id) && byId.get(id)?.para === byId.get(m.u[0]!)!.para
    const after: number[] = []
    for (let id = m.u[m.u.length - 1]! + 1; samePara(id); id++) {
      after.push(id)
      options.push({ ...m, u: [...m.u, ...after] })
    }
    const before: number[] = []
    for (let id = m.u[0]! - 1; samePara(id); id--) {
      before.unshift(id)
      options.push({ ...m, u: [...before, ...m.u] })
    }
  }
  if (m.at !== undefined) options.push(withoutActionText(m))
  // 对白里又有引号里的话、又有引号外的字，用原文会把提示语也说出来，不行
  const quoted = m.u.filter((id) => byId.get(id)!.quoted).length
  if (m.t !== undefined && (m.k !== 'd' || quoted === 0 || quoted === m.u.length)) {
    options.push(withoutText(m), withoutActionText(withoutText(m)))
  }
  return options
}

/** kept 从左往右在 original 里逐字对上以后，剩下的那段（去掉开头的标点）；对不上返回 null */
function restAfter(original: string, kept: string): string | null {
  const chars = stripPunct(kept)
  let j = 0
  let i = 0
  for (; i < original.length && j < chars.length; i++) if (original[i] === chars[j]) j++
  return j === chars.length ? original.slice(i).replace(/^[\p{P}\p{S}\p{Z}\s]+/u, '') : null
}

/**
 * 一块拆给几条（前一句是他的动作，后一句写环境），最后一条忘了写文字：补上前几条剩下的部分，没有剩下的就不要这条。
 * 不是这种情况返回 null
 */
function fillLastText(group: AiMessage[], byId: Map<number, Unit>): AiMessage[] | null {
  const last = group[group.length - 1]!
  const before = group.slice(0, -1)
  const [id] = last.u
  const sameUnit = group.every((m) => m.a === undefined && m.u.length === 1 && m.u[0] === id)
  if (before.length === 0 || !sameUnit || last.t !== undefined || before.some((m) => m.t === undefined)) return null
  const rest = restAfter(byId.get(id!)!.text, before.map((m) => m.t).join(''))
  if (rest === null) return null
  return rest === '' ? before : [...before, { ...last, t: rest }]
}

/**
 * 没通过检查的结果，只改出错的那几条，别的照用（需求 AI-05）：不为了错一处就整批不要、全按原文发。
 * - 编号写错、顺序乱了的：不要那条；说话人忘了写进 characters 的：补上，不是名字的当成拿不准是谁。
 * - 加了字、换了字、删多了的：先试着补上漏写的编号，再试着用原文、说话人不变，还不行就按原文当旁白。
 * - 漏掉的小块：按原文补一条旁白放回原来的位置；整段就是一句引号里的话的，补成不知道谁说的对白（需求 REC-06）。
 * fixed：按原文补上、改成旁白的小块。改完还通不过检查返回 null（不应该发生，防着）。不改传进来的 result。
 */
export function repairResult(units: Unit[], result: AiResult, knownNames: string[]): { result: AiResult; fixed: number[] } | null {
  const byId = new Map(units.map((u) => [u.id, u]))
  const fixed = new Set<number>()
  const characters = [...result.characters]
  const names = new Set([...knownNames, ...characters.flatMap((c) => [c.name, ...c.aliases])])

  const fixSpeaker = (m: AiMessage): AiMessage => {
    if (m.s === undefined || names.has(m.s)) return m
    const { s, ...rest } = m
    const name = s === '我' ? PROTAGONIST : s
    if (!NOT_NAMES.has(name)) {
      if (!names.has(name)) characters.push({ name, aliases: [] })
      names.add(name)
      return { ...rest, s: name }
    }
    if (m.k === 'd') return rest
    for (const id of m.u) fixed.add(id)
    return narrate(m.u)
  }
  /** 一组消息从头到尾用到的小块（中间漏掉的也算） */
  const span = (group: AiMessage[]) => {
    const from = Math.min(...group.map(minOf))
    const to = Math.max(...group.map(maxOf))
    return units.filter((u) => u.id >= from && u.id <= to)
  }
  const toNarration = (group: AiMessage[]): AiMessage[] => {
    const inside = span(group)
    for (const u of inside) fixed.add(u.id)
    return rawMessages(inside)
  }

  const tidied = result.messages.map((m) => fixIds(m, byId)).filter((m) => m !== null)
  let messages = keepOrdered(tidied).map(fixSpeaker)

  // 文字
  const used = usedIds({ characters, messages })
  messages = clusters(messages).flatMap((group) => {
    if (textProblem(byId, group) === null) return group
    const isFree = (id: number) => byId.has(id) && !used.has(id)
    const better = group.length === 1 ? rewrites(group[0]!, byId, isFree).find((m) => textProblem(byId, [m]) === null) : undefined
    const filled = fillLastText(group, byId)
    if (filled !== null && textProblem(byId, filled) === null) return filled
    if (better === undefined) return toNarration(group)
    for (const id of better.u) used.add(id)
    return [better]
  })

  // 漏掉的小块。改成旁白以后，挨着它的提示语可能又不能删了，所以补到没有为止
  for (;;) {
    const usedNow = usedIds({ characters, messages })
    const dialogue = dialogueIds({ characters, messages })
    const missing = units.filter((u) => !usedNow.has(u.id) && dropProblem(u, byId, dialogue) !== null)
    if (missing.length === 0) break
    messages = clusters(messages).flatMap((group) => {
      const inside = span(group)
      const lost = missing.filter((u) => inside.includes(u)) // 夹在这组消息用到的小块中间
      if (lost.length === 0) return group
      const [m] = group
      if (group.length === 1 && m!.a === undefined) {
        const filled = withoutText({ ...m!, u: [...m!.u, ...lost.map((u) => u.id)].sort((a, b) => a - b) })
        if (m!.k !== 'd' || filled.u.every((id) => byId.get(id)!.quoted)) return [filled]
      }
      return toNarration(group)
    })
    const covered = clusters(messages).flatMap(span)
    for (const u of missing) {
      if (covered.includes(u)) continue
      fixed.add(u.id)
      const alone = u.quoted && units.every((x) => x === u || x.para !== u.para)
      messages.push({ u: [u.id], k: alone ? 'd' : 'n' })
    }
    messages.sort((a, b) => minOf(a) - minOf(b) || maxOf(a) - maxOf(b))
  }

  const repaired: AiResult = { characters, messages }
  return validateResult(units, repaired, knownNames).ok ? { result: repaired, fixed: [...fixed].sort((a, b) => a - b) } : null
}
