import { describe, expect, it } from 'vitest'
import type { Unit } from '../../src/core/model'
import { piecesOf, splitPieces } from '../../src/core/parse/pieces'
import { renderUnit, splitUnits } from '../../src/core/parse/units'

const pieces = (text: string) => splitPieces(splitUnits(text))
/** 一句一项，和给 AI 看的一样（带引号） */
const lines = (text: string) => pieces(text).map((p) => renderUnit(p, true))
/** 引号里的话单独成一句的 */
const spoken = (text: string) => pieces(text).filter((p) => p.quoted).map((p) => p.text)

describe('splitPieces：一句一句', () => {
  it('引号外面每句话一句，引号里的话不管几句都是一句', () => {
    expect(lines('天黑了。林晚收起伞。“走吧。别等了。”她说。')).toEqual(['天黑了。', '林晚收起伞。', '“走吧。别等了。”', '她说。'])
  })

  it('一句不跨段；重新编号，记着在原文的哪几个小块里', () => {
    const list = pieces('天黑了。雨停了。\n“走吧。”林晚说。')
    expect(list.map((p) => [p.id, p.para, p.units])).toEqual([[1, 0, [1]], [2, 0, [1]], [3, 1, [2]], [4, 1, [3]]])
  })

  it('引号后面紧跟的标点归这句话：当对白时不要，写进叙述里时带上', () => {
    const [quote, rest] = pieces('“走吧”，林晚说。') as [Unit, Unit]
    expect([renderUnit(quote, false), renderUnit(quote, true), rest.text]).toEqual(['走吧', '“走吧”，', '林晚说。'])
  })

  it('只有标点的不单独成句，跟着前一句；整段只有标点的留着（换场景）', () => {
    expect(lines('他走了。……')).toEqual(['他走了。……'])
    expect(lines('“走吧。”。')).toEqual(['“走吧。”。'])
    expect(lines('＊＊＊\n天黑了。')).toEqual(['＊＊＊', '天黑了。'])
  })

  it('每句拼起来就是原文，一个字不多不少', () => {
    const text = '林晚说这叫“正义”，我不信。“走吧，”他说，“天黑了……”\n「好。」她点点头。\n“没有右引号'
    expect(lines(text).join('')).toBe(text.replace(/\n/g, ''))
  })
})

describe('splitPieces：引号里的是引用的词，不是说出来的话', () => {
  it('夹在句子里的词、名称，和整句在一起', () => {
    for (const text of [
      '他说这叫“正义”，我不信。',
      '这片荒原叫“断魂原”，名字听着吓人。',
      '我从来不曾如此感谢「身体能够行动」的状况。',
      '真的是家里的「任何地方」，包括厨房。',
      '柜子上写着“当归”“黄芪”，都褪了色。',
      '弩箭“啪”地掉在地上。',
      '她总说「没关系的。」这种话。',
    ]) {
      expect(lines(text)).toEqual([text])
      expect(spoken(text)).toEqual([])
    }
  })

  it('有人说出来的话，单独一句', () => {
    expect(spoken('“走吧。”')).toEqual(['走吧。'])
    expect(spoken('林晚说“走吧”，就出了门。')).toEqual(['走吧'])
    expect(spoken('林晚喊道：“快跑！”')).toEqual(['快跑！'])
    expect(spoken('“走吧，”陈默说，“天黑了。”')).toEqual(['走吧，', '天黑了。'])
    expect(spoken('“好”“走吧”')).toEqual(['好', '走吧'])
  })
})

describe('splitPieces：一对引号跨了几段', () => {
  it('中间几段也算引号里的话，段还是分开的；右引号后面照常', () => {
    const list = pieces('他念道：「第一句。\n第二句。\n第三句。」他放下信。')
    expect(list.map((p) => [p.para, p.quoted, p.text])).toEqual([
      [0, false, '他念道：'],
      [0, true, '第一句。'],
      [1, true, '第二句。'],
      [2, true, '第三句。'],
      [2, false, '他放下信。'],
    ])
  })

  it('每段开头都重新写左引号的、漏写了右引号的，照原来的切', () => {
    expect(spoken('“第一段。\n“第二段。”')).toEqual(['第一段。', '第二段。'])
    expect(spoken('“走吧。\n林晚推开门。\n“谁？”')).toEqual(['走吧。', '谁？'])
  })

  it('直引号前后一样，分不清是左是右，不往后找', () => {
    expect(spoken('"走吧。\n林晚推开门。\n"谁？"')).toEqual(['走吧。', '谁？'])
  })
})

describe('piecesOf', () => {
  it('取出这几个小块切成的句子', () => {
    const list = pieces('天黑了。雨停了。\n“走吧。”林晚说。')
    expect(piecesOf(list, [1]).map((p) => p.text)).toEqual(['天黑了。', '雨停了。'])
    expect(piecesOf(list, [2, 3]).map((p) => p.id)).toEqual([3, 4])
  })
})
