import { describe, expect, it } from 'vitest'
import { OBJECT_MARK } from '../../src/core/import/decode'
import type { MessageDraft } from '../../src/core/model'
import { imageNoOf, insertImages, splitImageUnits } from '../../src/core/parse/images'
import { splitUnits } from '../../src/core/parse/units'

const img = (no: number) => `${OBJECT_MARK}${no}`
const say = (ids: number[], text = ''): MessageDraft => ({ unitIds: ids, kind: 'narration', text, speakerId: 'n' })
const picture = (id: number, no: number): MessageDraft => ({ unitIds: [id], kind: 'image', text: '', speakerId: 'n', imageNo: no })

describe('插图小块（计划 12）', () => {
  it('单独一行"标记加编号"是插图，别的都不是', () => {
    const units = splitUnits(`林晚推开门。\n${img(3)}\n${img(12)}\n“${img(1)}”\n${img(2)}张`)
    expect(units.map(imageNoOf)).toEqual([null, 3, 12, null, null])
  })

  it('分开文字和插图，编号不变', () => {
    const { text, images } = splitImageUnits(splitUnits(`甲。\n${img(0)}\n乙。`))
    expect(text.map((u) => [u.id, u.text])).toEqual([
      [1, '甲。'],
      [3, '乙。'],
    ])
    expect(images.map((u) => u.id)).toEqual([2])
  })

  it('按原文位置插回去：最前、中间、最后，几张挨着的按顺序', () => {
    // 原文：图0 / 甲(2) / 图1 / 图2 / 乙丙(5,6) / 图3
    const units = splitUnits(`${img(0)}\n甲。\n${img(1)}\n${img(2)}\n乙。\n丙。\n${img(3)}`)
    const { images } = splitImageUnits(units)
    const out = insertImages([say([2], '甲。'), say([5, 6], '乙。丙。')], images, 'n')
    expect(out).toEqual([picture(1, 0), say([2], '甲。'), picture(3, 1), picture(4, 2), say([5, 6], '乙。丙。'), picture(7, 3)])
  })

  it('一批只有插图：都是小助手发的图', () => {
    const { images } = splitImageUnits(splitUnits(`${img(0)}\n${img(1)}`))
    expect(insertImages([], images, 'n')).toEqual([picture(1, 0), picture(2, 1)])
  })

  it('AI 把后面的小块挪到前面合并：图放在开头小块比它小的最后一条后面', () => {
    const { images } = splitImageUnits(splitUnits(`甲。\n${img(0)}\n乙。`))
    // 一条消息用了 1 和 3（跨过图），图跟在它后面
    expect(insertImages([say([1, 3])], images, 'n')).toEqual([say([1, 3]), picture(2, 0)])
  })

  it('没有插图原样返回', () => {
    const messages = [say([1])]
    expect(insertImages(messages, [], 'n')).toBe(messages)
  })
})
