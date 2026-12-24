import type { Unit } from '../model'
import { groupByPara } from '../parse/units'

/** 每章第一批的字数，等的时候能早点看到消息 */
export const FIRST_BATCH_CHARS = 1000
/** 之后每批的字数；整章不超过它就不分批 */
export const BATCH_CHARS = 4000
/** 每批前面附上上一批最后几块，只供参考 */
export const CONTEXT_UNITS = 5
/** 发给 AI 的一批最多这么多字；超过的（比如整章只有一段、没有换行）直接按原文发，不硬拆 */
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

/** 在最靠近中间的段落边界拆成两半；太短、只有一段返回 null */
export function splitHalf(units: Unit[]): [Unit[], Unit[]] | null {
  const paras = groupByPara(units)
  const total = lengthOf(units)
  if (paras.length < 2 || total < MIN_SPLIT_CHARS) return null
  let at = 1
  let best = Infinity
  let length = 0
  for (let i = 1; i < paras.length; i++) {
    length += lengthOf(paras[i - 1]!)
    const off = Math.abs(length - total / 2)
    if (off < best) {
      best = off
      at = i
    }
  }
  return [paras.slice(0, at).flat(), paras.slice(at).flat()]
}

/** 取出一批要输出的小块和参考小块 */
export function unitsOfBatch(units: Unit[], batch: Batch): { output: Unit[]; context: Unit[] } {
  const byId = new Map(units.map((u) => [u.id, u]))
  const pick = (ids: number[]) => ids.map((id) => byId.get(id)!)
  return { output: pick(batch.unitIds), context: pick(batch.contextIds) }
}
