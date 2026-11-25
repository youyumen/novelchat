import { describe, expect, it } from 'vitest'
import { groupByPara, renderUnit, splitUnits } from '../../src/core/parse/units'
import { EXAMPLE_TEXT } from './fixtures'

describe('splitUnits', () => {
  it('按引号边界切开，编号从 1 开始、跨段连续（设计文档 6.3）', () => {
    expect(splitUnits(EXAMPLE_TEXT).map((u) => [u.id, u.para, u.text, u.quoted])).toEqual([
      [1, 0, '林晚推开门，屋里一片漆黑。', false],
      [2, 1, '有人吗？', true],
      [3, 1, '她小声问。', false],
      [4, 2, '走吧，', true],
      [5, 2, '陈默说，', false],
      [6, 2, '天黑了。', true],
      [7, 3, '林晚笑了笑：', false],
      [8, 3, '怕什么。', true],
      [9, 4, '我没怕。', true],
      [10, 5, '林晚说：别怕。', false],
      [11, 6, '小默叹了口气，没再说话。', false],
    ])
  })

  it('支持「」『』和直引号，记下左右引号', () => {
    const units = splitUnits('「走吧。」他说。\n『好。』\n"嗯。"她点头。')
    expect(units.map((u) => [u.text, u.quoted, u.open, u.close])).toEqual([
      ['走吧。', true, '「', '」'],
      ['他说。', false, undefined, undefined],
      ['好。', true, '『', '』'],
      ['嗯。', true, '"', '"'],
      ['她点头。', false, undefined, undefined],
    ])
  })

  it('嵌在句子里的引号也切开', () => {
    expect(splitUnits('他说这叫“正义”，我不信。').map((u) => u.text)).toEqual(['他说这叫', '正义', '，我不信。'])
  })

  it('引号到段尾还没闭合，就算到段尾（长对白跨段的写法）', () => {
    expect(splitUnits('“第一段，\n“第二段。”').map((u) => [u.para, u.text, u.quoted, u.close])).toEqual([
      [0, '第一段，', true, undefined],
      [1, '第二段。', true, '”'],
    ])
  })

  it('引号里套别的引号时，只认外层', () => {
    expect(splitUnits('「他说『走』了。」').map((u) => u.text)).toEqual(['他说『走』了。'])
  })
})

describe('renderUnit / groupByPara', () => {
  const units = splitUnits(EXAMPLE_TEXT)

  it('renderUnit 可以带上或不带引号', () => {
    expect(renderUnit(units[1]!, true)).toBe('“有人吗？”')
    expect(renderUnit(units[1]!, false)).toBe('有人吗？')
    expect(renderUnit(units[0]!, true)).toBe('林晚推开门，屋里一片漆黑。')
  })

  it('groupByPara 按段分组', () => {
    expect(groupByPara(units).map((p) => p.map((u) => u.id))).toEqual([[1], [2, 3], [4, 5, 6], [7, 8], [9], [10], [11]])
  })
})
