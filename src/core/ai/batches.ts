import type { Unit } from '../model'
import { splitImageUnits } from '../parse/images'
import { endsSentence } from '../parse/longNarration'
import { piecesOf, splitPieces } from '../parse/pieces'
import { groupByPara } from '../parse/units'

/** 每章第一批的字数，等的时候能早点看到消息 */
export const FIRST_BATCH_CHARS = 1000
/** 之后每批的字数；整章不超过它就不分批 */
export const BATCH_CHARS = 4000
/** 每批前面附上上一批最后几块，只供参考 */
export const CONTEXT_UNITS = 5
/** 一次最多给 AI 这么多字；超过的（比如整章只有一段、没有换行）先对半拆开再问 */
export const MAX_AI_BATCH_CHARS = 8000

/** 用不了的一批对半拆开再问，少于这么多字就不再拆 */
export const MIN_SPLIT_CHARS = 500

export interface Batch {
  /** 这一批要 AI 输出的小块 */
  unitIds: number[]
  /** 只供参考、不要输出的小块 */
  contextIds: number[]
}

/** 一组小块一共多少字 */
export const lengthOf = (units: Unit[]) => units.reduce((n, u) => n + u.text.length, 0)

export function splitBatches(units: Unit[]): Batch[] {
  if (units.length === 0) return []
  if (lengthOf(units) <= BATCH_CHARS) return [{ unitIds: units.map((u) => u.id), contextIds: [] }]

  const batches: Unit[][] = []
  let current: Unit[] = []
  let length = 0
  for (const para of groupByPara(units)) {
    const paraLength = lengthOf(para)
    const limit = batches.length === 0 ? FIRST_BATCH_CHARS : BATCH_CHARS
    if (current.length > 0 && length + paraLength > limit) {
      batches.push(current)
      current = []
      length = 0
    }
    current.push(...para)
    length += paraLength
  }
  if (current.length > 0) batches.push(current)

  return batches.map((batch, i) => ({
    unitIds: batch.map((u) => u.id),
    contextIds: i === 0 ? [] : batches[i - 1]!.slice(-CONTEXT_UNITS).map((u) => u.id),
  }))
}

/** 在最靠近中间的段落边界拆成两半；只有一段就在一句话说完的地方拆。太短、拆不开返回 null */
export function splitHalf(units: Unit[]): [Unit[], Unit[]] | null {
  const total = lengthOf(units)
  if (units.length < 2 || total < MIN_SPLIT_CHARS) return null
  const all = units.map((_, i) => i).slice(1)
  const atPara = all.filter((i) => units[i]!.para !== units[i - 1]!.para)
  // 对白和它的提示语不拆开
  const atSentence = all.filter((i) => !units[i - 1]!.quoted && endsSentence(units[i - 1]!.text))
  const cuts = [atPara, atSentence, all].find((list) => list.length > 0)!
  const off = (i: number) => Math.abs(lengthOf(units.slice(0, i)) - total / 2)
  const at = cuts.reduce((best, i) => (off(i) < off(best) ? i : best))
  return [units.slice(0, at), units.slice(at)]
}

/** 取出一批要输出的小块和参考小块 */
export function unitsOfBatch(units: Unit[], batch: Batch): { output: Unit[]; context: Unit[] } {
  const byId = new Map(units.map((u) => [u.id, u]))
  const pick = (ids: number[]) => ids.map((id) => byId.get(id)!)
  return { output: pick(batch.unitIds), context: pick(batch.contextIds) }
}

/** 一批交给 AI 的句子（parse/pieces.ts）和参考的句子，不含插图。units：整章的小块 */
export function piecesOfBatch(units: Unit[], batch: Batch): { output: Unit[]; context: Unit[] } {
  const pieces = splitPieces(splitImageUnits(units).text)
  return { output: piecesOf(pieces, batch.unitIds), context: piecesOf(pieces, batch.contextIds) }
}
