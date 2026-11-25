import type { Unit } from '../model'
import { groupByPara } from '../parse/units'

/** 每章第一批的字数，等的时候能早点看到消息 */
export const FIRST_BATCH_CHARS = 1000
/** 之后每批的字数；整章不超过它就不分批 */
export const BATCH_CHARS = 4000
/** 每批前面附上上一批最后几块，只供参考 */
export const CONTEXT_UNITS = 5

export interface Batch {
  /** 这一批要 AI 输出的小块 */
  unitIds: number[]
  /** 只供参考、不要输出的小块 */
  contextIds: number[]
}

const lengthOf = (units: Unit[]) => units.reduce((n, u) => n + u.text.length, 0)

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
