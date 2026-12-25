import type { CharacterRef, Unit } from '../model'
import { CONTEXT_UNITS, lengthOf, MAX_AI_BATCH_CHARS, splitHalf } from './batches'
import type { AiError } from './chat'
import type { Problem } from './prompt'
import { parseAiResult, parseLoose, type AiCharacter, type AiMessage, type AiResult } from './protocol'
import { rawMessages, repairResult } from './repair'
import { validateResult } from './validate'

/** 一批的结果不好时一共问 AI 几次（需求 AI-05：重试一次） */
export const CONTENT_ATTEMPTS = 2
/** 程序按原文补的句子不超过这么多（或者占这一批的 5%），就不用再问一次 */
const FEW_FIXED = 3
const FEW_FIXED_SHARE = 0.05
/** 这么多句以上的一批，留给旁白的占到这么多，算 AI 偷懒，再问一次 */
const LAZY_MIN_UNITS = 20
const LAZY_SHARE = 0.85
/** 按原文补的超过一半，这个结果不用，对半拆开再问 */
const BROKEN_SHARE = 0.5

export type Reading = { ok: true; result: AiResult; fixed: number[]; reason?: string } | { ok: false; reason: string }

/**
 * 读 AI 对一批句子的返回：解析、检查；没通过的只修出错的那几条（repair.ts）。
 * fixed：按原文补上、改成旁白的句子；reason：修之前没通过的原因。整个都没法用才返回 ok: false。
 */
export function readReply(raw: string, units: Unit[], characters: CharacterRef[]): Reading {
  const knownNames = characters.filter((c) => !c.isNarrator).flatMap((c) => [c.name, ...c.aliases])
  const parsed = parseAiResult(raw)
  let reason = ''
  if (parsed.ok) {
    const checked = validateResult(units, parsed.value, knownNames)
    if (checked.ok) return { ok: true, result: parsed.value, fixed: [] }
    reason = checked.reason
  } else {
    reason = parsed.reason
  }
  const loose = parsed.ok ? parsed.value : parseLoose(raw)
  const repaired = loose && repairResult(units, loose, knownNames)
  return repaired ? { ok: true, ...repaired, reason } : { ok: false, reason }
}

/** 问一次 AI 的结果 */
export type Answer =
  /** characters：检查时用的人物表 */
  | { type: 'reply'; content: string; characters: CharacterRef[] }
  /** 回复太长被截断 */
  | { type: 'truncated' }
  /** 这段内容被拒 */
  | { type: 'refused' }
  /** 连不上、Key 不对这类问题 */
  | { type: 'stopped'; error: AiError }
  /** 不用再处理了（书删了、已经存好了） */
  | { type: 'gone' }

/** 问一次 AI。found：这一批前半段刚认出来、还没存的人物；problem：上一次哪里不好 */
export type Ask = (context: Unit[], units: Unit[], found: AiCharacter[], problem?: Problem) => Promise<Answer>

export type Recognized =
  /** raw：没有一句是 AI 分好的，整批都是原文 */
  | { type: 'ok'; result: AiResult; raw: boolean }
  | Extract<Answer, { type: 'stopped' | 'gone' }>

const isNarration = (m: AiMessage) => m.k === 'n'
const narrationUnits = (result: AiResult) => result.messages.filter(isNarration).flatMap((m) => m.u)
/** 没放到人物身上的句子数：旁白，和程序补的 */
const leftOver = ({ result, fixed }: Extract<Reading, { ok: true }>) => new Set([...narrationUnits(result), ...fixed]).size

/** 这个结果要不要再问一次；要的话返回告诉 AI 的话 */
function problemOf(reading: Extract<Reading, { ok: true }>, units: Unit[]): Problem | undefined {
  const { result, fixed, reason } = reading
  if (fixed.length > Math.max(FEW_FIXED, units.length * FEW_FIXED_SHARE)) return { reason: reason ?? '' }
  if (units.length >= LAZY_MIN_UNITS && new Set(narrationUnits(result)).size >= units.length * LAZY_SHARE) {
    return { narration: result.messages.filter(isNarration).length, total: result.messages.length }
  }
  return undefined
}

/**
 * 把一批句子变成消息（设计文档 6.4）：问 AI，错的地方程序修。错得多、或者几乎都留给了旁白，再问一次，用放到人物身上多的那次。
 * 还是用不了（读不出来、被截断、内容被拒），或者一开始就太长，就对半拆开分别问，拆到不能再拆的那一小段才按原文发成旁白。
 */
export async function recognize(ask: Ask, units: Unit[], context: Unit[], found: AiCharacter[] = []): Promise<Recognized> {
  const halves = splitHalf(units)
  let best: Extract<Reading, { ok: true }> | undefined
  let problem: Problem | undefined
  let attempts = lengthOf(units) > MAX_AI_BATCH_CHARS ? CONTENT_ATTEMPTS : 0 // 太长的不问，直接拆
  while (attempts < CONTENT_ATTEMPTS) {
    const answer = await ask(context, units, found, problem)
    if (answer.type === 'stopped' || answer.type === 'gone') return answer
    if (answer.type === 'refused') {
      if (context.length === 0) break // 原样再问还是会被拒
      context = [] // 被拒的可能是上一段带过来的参考，去掉再问
      continue
    }
    attempts++
    if (answer.type === 'truncated') {
      if (halves) break // 原样再问多半还是太长
      problem = undefined
      continue
    }
    const reading = readReply(answer.content, units, answer.characters)
    if (!reading.ok) {
      problem = { reason: reading.reason }
      continue
    }
    if (best === undefined || leftOver(reading) < leftOver(best)) best = reading
    problem = problemOf(reading, units)
    if (problem === undefined) break
  }

  if (best !== undefined && (best.fixed.length <= units.length * BROKEN_SHARE || !halves)) {
    return { type: 'ok', result: best.result, raw: false }
  }
  if (!halves) return { type: 'ok', result: { characters: [], messages: rawMessages(units) }, raw: true }

  const [first, second] = halves
  const a = await recognize(ask, first, context, found)
  if (a.type !== 'ok') return a
  const b = await recognize(ask, second, first.slice(-CONTEXT_UNITS), [...found, ...a.result.characters])
  if (b.type !== 'ok') return b
  return {
    type: 'ok',
    result: { characters: [...a.result.characters, ...b.result.characters], messages: [...a.result.messages, ...b.result.messages] },
    raw: a.raw && b.raw,
  }
}
