import { describe, expect, it } from 'vitest'
import { MIN_SPLIT_CHARS, piecesOfBatch, splitBatches, splitHalf, unitsOfBatch } from '../../src/core/ai/batches'
import type { Unit } from '../../src/core/model'
import { OBJECT_MARK } from '../../src/core/import/decode'
import { splitPieces } from '../../src/core/parse/pieces'
import { splitUnits } from '../../src/core/parse/units'

const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i)

/** paraCount 段，每段 perPara 块，每块 chars 个字 */
function makeUnits(paraCount: number, perPara: number, chars: number): Unit[] {
  const units: Unit[] = []
  for (let p = 0; p < paraCount; p++) {
    for (let k = 0; k < perPara; k++) units.push({ id: units.length + 1, para: p, text: '字'.repeat(chars), quoted: false })
  }
  return units
}

describe('splitBatches', () => {
  it('没有小块就没有批', () => {
    expect(splitBatches([])).toEqual([])
  })

  it('不超过 4000 字的章节只有一批', () => {
    expect(splitBatches(makeUnits(40, 1, 100))).toEqual([{ unitIds: range(1, 40), contextIds: [] }])
  })

  it('长章节：第一批约 1000 字，之后每批约 4000 字；后面的批带上一批最后 5 块作参考', () => {
    const batches = splitBatches(makeUnits(60, 1, 100))
    expect(batches.map((b) => b.unitIds.length)).toEqual([10, 40, 10])
    expect(batches[0]!.contextIds).toEqual([])
    expect(batches[1]!.contextIds).toEqual(range(6, 10))
    expect(batches[2]!.contextIds).toEqual(range(46, 50))
  })

  it('同一段的小块不会被分到两批', () => {
    // 每段 3 块 × 150 字 = 450 字，共 12 段 5400 字
    const batches = splitBatches(makeUnits(12, 3, 150))
    expect(batches.map((b) => b.unitIds.length)).toEqual([6, 24, 6])
  })
})

describe('unitsOfBatch', () => {
  it('取出这一批要输出的小块和参考小块', () => {
    const { output, context } = unitsOfBatch(splitUnits('甲。\n乙。\n丙。'), { unitIds: [3], contextIds: [1, 2] })
    expect(output.map((u) => u.text)).toEqual(['丙。'])
    expect(context.map((u) => u.text)).toEqual(['甲。', '乙。'])
  })
})

describe('piecesOfBatch', () => {
  it('这一批要交给 AI 的句子和参考的句子，不含插图；编号是整章里的第几句', () => {
    const units = splitUnits(`天黑了。雨停了。\n${OBJECT_MARK}0\n“走吧。”林晚说。`)
    const { output, context } = piecesOfBatch(units, { unitIds: [2, 3, 4], contextIds: [1] })
    expect(context.map((u) => [u.id, u.text])).toEqual([[1, '天黑了。'], [2, '雨停了。']])
    expect(output.map((u) => [u.id, u.text])).toEqual([[3, '走吧。'], [4, '林晚说。']])
  })
})

describe('splitHalf', () => {
  it('在最靠近中间的段落边界拆开，不拆断段落', () => {
    const [a, b] = splitHalf(makeUnits(5, 2, 100))!
    expect([a.map((u) => u.id), b.map((u) => u.id)]).toEqual([range(1, 4), range(5, 10)])
    const long = splitUnits(['字'.repeat(100), '字'.repeat(900), '字'.repeat(100)].join('\n'))
    expect(splitHalf(long)!.map((half) => half.length)).toEqual([1, 2])
  })

  it('只有一段：在一句话说完的地方拆，对白和它后面的提示语不拆开', () => {
    const filler = `${'字'.repeat(149)}。`
    const units = splitPieces(splitUnits(`${filler}${filler}“走吧。”林晚说。${filler}${filler}`))
    const [a, b] = splitHalf(units)!
    expect([a.map((u) => u.id), b.map((u) => u.id)]).toEqual([[1, 2], [3, 4, 5, 6]])
  })

  it('太短、只有一句的不拆', () => {
    expect(splitHalf(makeUnits(4, 1, MIN_SPLIT_CHARS / 4 - 1))).toBeNull()
    expect(splitHalf(makeUnits(1, 1, MIN_SPLIT_CHARS))).toBeNull()
  })
})
