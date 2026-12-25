import { describe, expect, it } from 'vitest'
import { buildRawFallback } from '../../src/core/ai/fallback'
import { mergeCharacters, mergeResult } from '../../src/core/ai/merge'
import type { AiResult } from '../../src/core/ai/protocol'
import type { CharacterRef } from '../../src/core/model'
import { splitPieces } from '../../src/core/parse/pieces'
import { splitUnits } from '../../src/core/parse/units'
import { EXAMPLE_RESULT, EXAMPLE_TEXT, LINWAN, NARRATOR } from './fixtures'

const idMaker = () => {
  let n = 1
  return () => `c${++n}`
}
const s30 = '一'.repeat(29) + '。'

describe('mergeResult', () => {
  it('设计文档 6.3 的例子', () => {
    const chars = [NARRATOR, LINWAN]
    const before = structuredClone(chars)
    const out = mergeResult(splitUnits(EXAMPLE_TEXT), EXAMPLE_RESULT, chars, idMaker())
    expect(out.newCharacters).toEqual([{ id: 'c2', name: '陈默', aliases: ['小默', '陈先生'], isNarrator: false }])
    expect(out.characterUpdates).toEqual([])
    expect(out.messages).toEqual([
      { unitIds: [1], kind: 'narration', text: '林晚推开门，屋里一片漆黑。', speakerId: 'n' },
      { unitIds: [2, 3], kind: 'dialogue', text: '有人吗？', action: '小声问。', speakerId: 'c1' },
      { unitIds: [4], kind: 'dialogue', text: '走吧，', speakerId: 'c2' },
      { unitIds: [6], kind: 'dialogue', text: '天黑了。', speakerId: 'c2' },
      { unitIds: [7, 8], kind: 'dialogue', text: '怕什么。', action: '笑了笑', speakerId: 'c1' },
      { unitIds: [9], kind: 'dialogue', text: '我没怕。', speakerId: 'c2' },
      { unitIds: [10], kind: 'dialogue', text: '别怕。', speakerId: 'c1' },
      { unitIds: [11], kind: 'action', text: '叹了口气，没再说话', speakerId: 'c2' },
    ])
    expect(chars).toEqual(before)
  })

  it('AI 返回的名字是已有人物的别名，就归到这个人，新名字加进别名', () => {
    const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
    const result: AiResult = { characters: [{ name: '小默', aliases: ['陈先生'] }], messages: [{ u: [1], k: 'd', s: '陈先生' }] }
    const chars = [NARRATOR, chenmo]
    const before = structuredClone(chars)
    const out = mergeResult(splitUnits('“走吧。”'), result, chars, idMaker())
    expect(out.newCharacters).toEqual([])
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '陈默', aliases: ['小默', '陈先生'] }])
    expect(out.messages).toEqual([{ unitIds: [1], kind: 'dialogue', text: '走吧。', speakerId: 'c9' }])
    expect(chars).toEqual(before) // 不改传进来的对象
  })

  it('拿不准说话人的对白是某人（speakerId = null）', () => {
    const result: AiResult = { characters: [], messages: [{ u: [1], k: 'd' }] }
    expect(mergeResult(splitUnits('“走吧。”'), result, [NARRATOR], idMaker()).messages[0]!.speakerId).toBeNull()
  })

  it('超过 80 字的拆成几条，都记着同一个小块；人物说的话、括号也拆，都是他的', () => {
    const result: AiResult = { characters: [], messages: [{ u: [1], k: 'n' }] }
    const out = mergeResult(splitUnits(s30 + s30 + s30), result, [NARRATOR], idMaker())
    expect(out.messages.map((m) => [m.text, m.unitIds])).toEqual([[s30 + s30, [1]], [s30, [1]]])
    expect(out.messages[0]!.unitIds).not.toBe(out.messages[1]!.unitIds) // 每条有自己的数组
    const long = splitUnits(`“${s30 + s30 + s30}”\n${s30 + s30 + s30}`)
    const his: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '林晚' }, { u: [2], k: 'm', s: '林晚' }] }
    expect(mergeResult(long, his, [NARRATOR, LINWAN], idMaker()).messages.map((m) => [m.kind, m.text, m.speakerId])).toEqual([
      ['dialogue', s30 + s30, 'c1'],
      ['dialogue', s30, 'c1'],
      ['action', s30 + s30, 'c1'],
      ['action', s30, 'c1'],
    ])
  })

  it('引号不是对白时，作为旁白保留原来的引号', () => {
    const result: AiResult = { characters: [], messages: [{ u: [1, 2, 3], k: 'n' }] }
    const out = mergeResult(splitUnits('他说这叫“正义”，我不信。'), result, [NARRATOR], idMaker())
    expect(out.messages[0]!.text).toBe('他说这叫“正义”，我不信。')
  })

  it('没有旁白时报错', () => {
    expect(() => mergeResult(splitUnits('甲。'), { characters: [], messages: [{ u: [1], k: 'n' }] }, [LINWAN], idMaker())).toThrow('缺少旁白')
  })

  it('别人已经有的名字，不会加进这个人的别名', () => {
    const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
    const result: AiResult = { characters: [{ name: '林晚', aliases: ['小默'] }], messages: [{ u: [1], k: 'd', s: '小默' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, LINWAN, chenmo], idMaker())
    expect(out.characterUpdates).toEqual([])
    expect(out.messages[0]!.speakerId).toBe('c9')
  })

  it('同一批里前面的人已经用了的名字，后面的人不能再要', () => {
    const result: AiResult = {
      characters: [{ name: '王五', aliases: ['老王'] }, { name: '林晚', aliases: ['老王'] }],
      messages: [{ u: [1], k: 'd', s: '老王' }],
    }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, LINWAN], idMaker())
    expect(out.newCharacters).toEqual([{ id: 'c2', name: '王五', aliases: ['老王'], isNarrator: false }])
    expect(out.characterUpdates).toEqual([])
    expect(out.messages[0]!.speakerId).toBe('c2')
  })

  it('新人物的别名去掉重复的和他自己的名字', () => {
    const result: AiResult = { characters: [{ name: '王五', aliases: ['王五', '老王', '老王'] }], messages: [{ u: [1], k: 'd', s: '王五' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR], idMaker())
    expect(out.newCharacters).toEqual([{ id: 'c2', name: '王五', aliases: ['老王'], isNarrator: false }])
  })

  it('代词不当别名（AI 会写"我"是主角的别名）：新写的、以前存下的都不要，换了别人当"我"才不会认错', () => {
    const hero: CharacterRef = { id: 'c9', name: '鲁迪', aliases: ['小鲁迪', '我'], isNarrator: false }
    const found = [{ name: '鲁迪', aliases: ['我', '鲁迪乌斯'] }, { name: '塞妮丝', aliases: ['她', '我们'] }]
    const out = mergeCharacters(found, [NARRATOR, hero], idMaker())
    expect(out.people.map((c) => [c.name, c.aliases])).toEqual([
      ['鲁迪', ['小鲁迪', '鲁迪乌斯']],
      ['塞妮丝', []],
    ])
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '鲁迪', aliases: ['小鲁迪', '鲁迪乌斯'] }])
  })

  it('外国人的全名换成平时叫的那一截（别名里写着的），全名留作别名；新人物、以前存下的都换', () => {
    const paul: CharacterRef = { id: 'c9', name: '保罗・格雷拉特', aliases: ['父亲大人', '保罗'], isNarrator: false }
    const found = [
      { name: '夏洛克·福尔摩斯', aliases: ['福尔摩斯先生', '福尔摩斯'] },
      { name: '主角', aliases: ['鲁迪乌斯・格雷拉特', '鲁迪乌斯'] },
    ]
    const out = mergeCharacters(found, [NARRATOR, paul], idMaker())
    expect(out.people.map((c) => [c.name, c.aliases])).toEqual([
      ['保罗', ['保罗・格雷拉特', '父亲大人']],
      ['福尔摩斯', ['夏洛克·福尔摩斯', '福尔摩斯先生']],
      ['鲁迪乌斯', ['鲁迪乌斯・格雷拉特', '主角']],
    ])
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '保罗', aliases: ['保罗・格雷拉特', '父亲大人'] }])
    // 换过名字以后，写全名的还是他
    const again = mergeResult(splitUnits('“走吧。”'), { characters: [], messages: [{ u: [1], k: 'd', s: '夏洛克·福尔摩斯' }] }, [NARRATOR, ...out.people], idMaker())
    expect(again.messages[0]!.speakerId).toBe(out.people[1]!.id)
    expect(again.characterUpdates).toEqual([])
  })

  it('全名的哪一截都没人这么叫（别名只有小名），名字不动', () => {
    const out = mergeCharacters([{ name: '鲁迪乌斯・格雷拉特', aliases: ['鲁迪'] }], [NARRATOR], idMaker())
    expect(out.people.map((c) => [c.name, c.aliases])).toEqual([['鲁迪乌斯・格雷拉特', ['鲁迪']]])
  })

  it('只是称呼和别人的别名一样（大哥、师父），不算同一个人', () => {
    const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: ['大哥'], isNarrator: false }
    const result: AiResult = { characters: [{ name: '王五', aliases: ['大哥'] }], messages: [{ u: [1], k: 'd', s: '王五' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, chenmo], idMaker())
    expect(out.newCharacters).toEqual([{ id: 'c2', name: '王五', aliases: [], isNarrator: false }])
    expect(out.characterUpdates).toEqual([])
    expect(out.messages[0]!.speakerId).toBe('c2')
  })

  it('AI 拿新称呼当名字、把原名写进别名，还是同一个人', () => {
    const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
    const result: AiResult = { characters: [{ name: '陈先生', aliases: ['陈默'] }], messages: [{ u: [1], k: 'd', s: '陈先生' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, chenmo], idMaker())
    expect(out.newCharacters).toEqual([])
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '陈默', aliases: ['小默', '陈先生'] }])
    expect(out.messages[0]!.speakerId).toBe('c9')
  })

  it('同一批两个新人物有同一个称呼，还是两个人，称呼归先出现的', () => {
    const result: AiResult = {
      characters: [{ name: '王五', aliases: ['老王'] }, { name: '张三', aliases: ['老王'] }],
      messages: [{ u: [1], k: 'd', s: '张三' }],
    }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR], idMaker())
    expect(out.newCharacters).toEqual([
      { id: 'c2', name: '王五', aliases: ['老王'], isNarrator: false },
      { id: 'c3', name: '张三', aliases: [], isNarrator: false },
    ])
    expect(out.messages[0]!.speakerId).toBe('c3')
  })

  it('新名字加上已有人物的别名，算新人物（拿不准时宁可分开）；别名还归原来的人', () => {
    const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
    const result: AiResult = { characters: [{ name: '默哥', aliases: ['小默'] }], messages: [{ u: [1], k: 'd', s: '默哥' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, chenmo], idMaker())
    expect(out.newCharacters).toEqual([{ id: 'c2', name: '默哥', aliases: [], isNarrator: false }])
    expect(out.characterUpdates).toEqual([])
    expect(out.messages[0]!.speakerId).toBe('c2')
  })

  it('"主角"有了真名：真名当名字，"主角"变成别名；之后写"主角"的还是他', () => {
    const hero: CharacterRef = { id: 'c9', name: '主角', aliases: [], isNarrator: false }
    const result: AiResult = { characters: [{ name: '主角', aliases: ['鲁迪', '鲁迪乌斯'] }], messages: [{ u: [1], k: 'd', s: '主角' }] }
    const chars = [NARRATOR, hero]
    const before = structuredClone(chars)
    const out = mergeResult(splitUnits('“走吧。”'), result, chars, idMaker())
    expect(out.newCharacters).toEqual([])
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '鲁迪', aliases: ['主角', '鲁迪乌斯'] }])
    expect(out.messages[0]!.speakerId).toBe('c9')
    expect(chars).toEqual(before)
  })

  it('"主角"以前就有了别名（还没改名的旧数据），这一批没加新别名也改用真名', () => {
    const hero: CharacterRef = { id: 'c9', name: '主角', aliases: ['鲁迪'], isNarrator: false }
    const result: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '鲁迪' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, hero], idMaker())
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '鲁迪', aliases: ['主角'] }])
    expect(out.messages[0]!.speakerId).toBe('c9')
  })

  it('新人物叫"主角"：带着真名就用真名，没有真名就先叫"主角"', () => {
    const named: AiResult = { characters: [{ name: '主角', aliases: ['鲁迪'] }], messages: [{ u: [1], k: 'd', s: '主角' }] }
    const out = mergeResult(splitUnits('“走吧。”'), named, [NARRATOR], idMaker())
    expect(out.newCharacters).toEqual([{ id: 'c2', name: '鲁迪', aliases: ['主角'], isNarrator: false }])
    expect(out.messages[0]!.speakerId).toBe('c2')
    const unnamed: AiResult = { characters: [{ name: '主角', aliases: [] }], messages: [{ u: [1], k: 'd', s: '主角' }] }
    expect(mergeResult(splitUnits('“走吧。”'), unnamed, [NARRATOR], idMaker()).newCharacters[0]!.name).toBe('主角')
  })

  it('用称呼当名字的新人物（title）：记下这个称呼；有了别名就改用第一个别名，称呼留作别名；之后不再改', () => {
    const units = splitUnits('“走吧。”')
    const first: AiResult = { characters: [{ name: '少年', aliases: [], title: true }], messages: [{ u: [1], k: 'd', s: '少年' }] }
    const born = mergeResult(units, first, [NARRATOR], idMaker())
    expect(born.newCharacters).toEqual([{ id: 'c2', name: '少年', aliases: [], isNarrator: false, titleName: '少年' }])

    const boy = born.newCharacters[0]!
    const named: AiResult = { characters: [{ name: '少年', aliases: ['希露弗', '露菲'] }], messages: [{ u: [1], k: 'd', s: '少年' }] }
    const out = mergeResult(units, named, [NARRATOR, boy], idMaker())
    expect(out.characterUpdates).toEqual([{ id: 'c2', name: '希露弗', aliases: ['少年', '露菲'] }])
    expect(out.messages[0]!.speakerId).toBe('c2')

    const renamed: CharacterRef = { ...boy, name: '希露弗', aliases: ['少年', '露菲'] }
    const later: AiResult = { characters: [{ name: '希露弗', aliases: ['希露菲'] }], messages: [{ u: [1], k: 'd', s: '少年' }] }
    const again = mergeResult(units, later, [NARRATOR, renamed], idMaker())
    expect(again.characterUpdates).toEqual([{ id: 'c2', name: '希露弗', aliases: ['少年', '露菲', '希露菲'] }])
    expect(again.messages[0]!.speakerId).toBe('c2')
  })

  it('新人物第一次出场就带着 title 和真名：直接用真名', () => {
    const result: AiResult = { characters: [{ name: '黑衣人', aliases: ['陈默'], title: true }], messages: [{ u: [1], k: 'd', s: '黑衣人' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR], idMaker())
    expect(out.newCharacters).toEqual([{ id: 'c2', name: '陈默', aliases: ['黑衣人'], isNarrator: false, titleName: '黑衣人' }])
    expect(out.messages[0]!.speakerId).toBe('c2')
  })

  it('已经在人物表里的人，AI 再写 title 不算（只在第一次出场时认），名字不变', () => {
    const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
    const result: AiResult = { characters: [{ name: '陈默', aliases: ['小默', '陈先生'], title: true }], messages: [{ u: [1], k: 'd', s: '陈默' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, chenmo], idMaker())
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '陈默', aliases: ['小默', '陈先生'] }])
  })

  it('以前存下的人物没有记称呼：有了别名也不改名（只有"主角"会改）', () => {
    const boy: CharacterRef = { id: 'c9', name: '少年', aliases: ['希露弗'], isNarrator: false }
    const result: AiResult = { characters: [{ name: '少年', aliases: ['希露弗', '露菲'] }], messages: [{ u: [1], k: 'd', s: '少年' }] }
    const out = mergeResult(splitUnits('“走吧。”'), result, [NARRATOR, boy], idMaker())
    expect(out.characterUpdates).toEqual([{ id: 'c9', name: '少年', aliases: ['希露弗', '露菲'] }])
  })

  it('AI 改过的对白文字整个包在一对引号里时，去掉这对引号', () => {
    const units = splitUnits('“走吧。”')
    const wrapped: AiResult = { characters: [], messages: [{ u: [1], k: 'd', t: '“走吧。”' }] }
    expect(mergeResult(units, wrapped, [NARRATOR], idMaker()).messages[0]!.text).toBe('走吧。')
    const straight: AiResult = { characters: [], messages: [{ u: [1], k: 'd', t: '"走吧。"' }] }
    expect(mergeResult(units, straight, [NARRATOR], idMaker()).messages[0]!.text).toBe('走吧。')
    const notOnePair: AiResult = { characters: [], messages: [{ u: [1], k: 'd', t: '“走吧。”他说“好。”' }] }
    expect(mergeResult(units, notOnePair, [NARRATOR], idMaker()).messages[0]!.text).toBe('“走吧。”他说“好。”')
  })

  it('跨段的消息，段和段之间换行', () => {
    const result: AiResult = { characters: [], messages: [{ u: [1, 2], k: 'n' }] }
    expect(mergeResult(splitUnits('他走了\n她来了。'), result, [NARRATOR], idMaker()).messages[0]!.text).toBe('他走了\n她来了。')
  })

  it('AI 改过的旁白超过 80 字也要拆', () => {
    const result: AiResult = { characters: [], messages: [{ u: [1], k: 'n', t: s30 + s30 + s30 }] }
    const out = mergeResult(splitUnits(s30 + s30 + s30 + '他说。'), result, [NARRATOR], idMaker())
    expect(out.messages.map((m) => m.text)).toEqual([s30 + s30, s30])
  })

  it('同一段里相邻的旁白，前一条没说完一句话，拼回一条', () => {
    const units = splitUnits('喂喂，这是这个国家的「痛痛飞走」吗？')
    const twoParts: AiResult = { characters: [], messages: [{ u: [1, 2], k: 'n' }, { u: [3], k: 'n' }] }
    expect(mergeResult(units, twoParts, [NARRATOR], idMaker()).messages).toEqual([
      { unitIds: [1, 2, 3], kind: 'narration', text: '喂喂，这是这个国家的「痛痛飞走」吗？', speakerId: 'n' },
    ])
    const threeParts: AiResult = { characters: [], messages: [{ u: [1], k: 'n' }, { u: [2], k: 'n' }, { u: [3], k: 'n' }] }
    expect(mergeResult(units, threeParts, [NARRATOR], idMaker()).messages.map((m) => m.text)).toEqual(['喂喂，这是这个国家的「痛痛飞走」吗？'])
  })

  it('同一段里挨着的、同一个人的叙述拼成一条（AI 一句给一条）', () => {
    const units = splitPieces(splitUnits('林晚收起伞。她在门口站了一会儿。雨还在下。\n她敲了敲门。'))
    const result: AiResult = {
      characters: [],
      messages: [{ u: [1], k: 'm', s: '林晚' }, { u: [2], k: 'm', s: '林晚' }, { u: [3], k: 'n' }, { u: [4], k: 'm', s: '林晚' }],
    }
    expect(mergeResult(units, result, [NARRATOR, LINWAN], idMaker()).messages).toEqual([
      { unitIds: [1], kind: 'action', text: '收起伞。在门口站了一会儿。', speakerId: 'c1' }, // 每句开头的名字、代词都去掉
      { unitIds: [1], kind: 'narration', text: '雨还在下。', speakerId: 'n' },
      { unitIds: [2], kind: 'action', text: '敲了敲门。', speakerId: 'c1' }, // 换了一段，另起一条
    ])
  })

  it('AI 改过文字的、不在同一段的、中间隔着别人的消息，都不拼；引号里的话一句一条', () => {
    const sentences: AiResult = { characters: [], messages: [{ u: [1], k: 'n', t: '他走了。' }, { u: [1], k: 'n', t: '她来了。' }] }
    expect(mergeResult(splitUnits('他走了。她来了。'), sentences, [NARRATOR], idMaker()).messages.map((m) => m.text)).toEqual(['他走了。', '她来了。'])
    const paras: AiResult = { characters: [], messages: [{ u: [1], k: 'n' }, { u: [2], k: 'n' }] }
    expect(mergeResult(splitUnits('他走到\n门口。'), paras, [NARRATOR], idMaker()).messages).toHaveLength(2)
    const between: AiResult = { characters: [], messages: [{ u: [1], k: 'n' }, { u: [2], k: 'm', s: '林晚' }, { u: [3], k: 'n' }] }
    const three = splitPieces(splitUnits('天黑了。林晚笑了。雨停了。'))
    expect(mergeResult(three, between, [NARRATOR, LINWAN], idMaker()).messages.map((m) => m.text)).toEqual(['天黑了。', '笑了。', '雨停了。'])
    const quotes: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '林晚' }, { u: [2], k: 'd', s: '林晚' }] }
    expect(mergeResult(splitUnits('“走吧。”“天黑了。”'), quotes, [NARRATOR, LINWAN], idMaker()).messages).toHaveLength(2)
  })

  it('拼回以后超过 80 字，再按句子拆开', () => {
    const head = '一'.repeat(40)
    const tail = '二'.repeat(20) + '？'
    const last = '三'.repeat(29) + '。'
    const result: AiResult = { characters: [], messages: [{ u: [1, 2], k: 'n' }, { u: [3], k: 'n' }] }
    const out = mergeResult(splitUnits(`${head}「词」${tail}${last}`), result, [NARRATOR], idMaker())
    expect(out.messages.map((m) => [m.text, m.unitIds])).toEqual([
      [`${head}「词」${tail}`, [1, 2, 3]],
      [last, [1, 2, 3]],
    ])
  })

  it('动作和括号消息里的引号照原样保留，只有对白不带引号', () => {
    const units = splitUnits('“走吧。”他比了个“OK”的手势。\n他比了个“OK”的手势。')
    const result: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '林晚' }, { u: [2, 3, 4], k: 'm', s: '林晚' }, { u: [5, 6, 7], k: 'm', s: '林晚' }] }
    const out = mergeResult(units, result, [NARRATOR, LINWAN], idMaker())
    expect(out.messages.map((m) => [m.text, m.action])).toEqual([
      ['走吧。', '比了个“OK”的手势。'],
      ['比了个“OK”的手势。', undefined],
    ])
  })

  it('存下的是原文小块的编号，不是交给 AI 的那句的编号', () => {
    const units = splitPieces(splitUnits('天黑了。雨停了。“走吧。”林晚说完，推开门。'))
    expect(units.map((u) => [u.id, u.units])).toEqual([[1, [1]], [2, [1]], [3, [2]], [4, [3]]])
    const result: AiResult = { characters: [], messages: [{ u: [1], k: 'n' }, { u: [2], k: 'n' }, { u: [3], k: 'd', s: '林晚' }, { u: [4], k: 'm', s: '林晚' }] }
    expect(mergeResult(units, result, [NARRATOR, LINWAN], idMaker()).messages.map((m) => [m.unitIds, m.text])).toEqual([[[1], '天黑了。雨停了。'], [[2, 3], '走吧。']])
  })
})

describe('动作附在对白后面（程序按固定规则附，不问 AI）', () => {
  /** 引号里的话是林晚说的，别的句子是 who 的动作；看每条的文字和附带的动作 */
  const shown = (text: string, who = '林晚') => {
    const units = splitPieces(splitUnits(text))
    const messages = units.map((u): AiResult['messages'][number] => (u.quoted ? { u: [u.id], k: 'd', s: '林晚' } : { u: [u.id], k: 'm', s: who }))
    const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: [], isNarrator: false }
    return mergeResult(units, { characters: [], messages }, [NARRATOR, LINWAN, chenmo], idMaker()).messages.map((m) => (m.action === undefined ? m.text : `${m.text}（${m.action}）`))
  }

  it('写在话后面的、引出下一句话的（冒号结尾）都附上', () => {
    expect(shown('“走吧。”她站起身来。')).toEqual(['走吧。（站起身来。）'])
    expect(shown('林晚笑了笑：“走吧。”')).toEqual(['走吧。（笑了笑）'])
    expect(shown('林晚笑了笑，“走吧。”')).toEqual(['走吧。（笑了笑）'])
    expect(shown('“走吧。”她顿了顿，“天黑了。”')).toEqual(['走吧。（顿了顿）', '天黑了。'])
    expect(shown('“走吧。”她站起身来。她看着门口：“天黑了。”')).toEqual(['走吧。', '天黑了。（站起身来。看着门口）'])
  })

  it('写在话前面、自己是完整一句的，单独一条', () => {
    expect(shown('林晚推开门。“走吧。”')).toEqual(['推开门。', '走吧。'])
  })

  it('一句话只附一个；太长的、别人的、不在同一段的单独一条', () => {
    expect(shown('林晚笑了笑：“走吧。”她站起身来。')).toEqual(['走吧。（笑了笑）', '站起身来。'])
    const long = `林晚${'一'.repeat(21)}：`
    expect(shown(`${long}“走吧。”`)).toEqual(['一'.repeat(21), '走吧。'])
    expect(shown('“走吧。”陈默站起身来。', '陈默')).toEqual(['走吧。', '站起身来。'])
    expect(shown('“走吧。”\n林晚站起身来。')).toEqual(['走吧。', '站起身来。'])
  })

  it('只说明谁在说话的不要，"，说道"也去掉；带描写的留着', () => {
    expect(shown('“走吧。”林晚说。')).toEqual(['走吧。'])
    expect(shown('林晚接着问道：“走吗？”')).toEqual(['走吗？'])
    expect(shown('林晚叹了口气，说道：“走吧。”')).toEqual(['走吧。（叹了口气）'])
    expect(shown('“走吧。”林晚小声说。')).toEqual(['走吧。（小声说。）'])
  })

  it('不知道是谁说的话不附', () => {
    const result: AiResult = { characters: [], messages: [{ u: [1], k: 'd' }, { u: [2], k: 'm', s: '林晚' }] }
    const out = mergeResult(splitUnits('“走吧。”林晚站起身来。'), result, [NARRATOR, LINWAN], idMaker()).messages
    expect(out.map((m) => [m.text, m.action])).toEqual([['走吧。', undefined], ['站起身来。', undefined]])
  })

  it('一句话太长拆成几条：写在话前面的动作跟着第一条，写在后面的跟着最后一条', () => {
    const speech = `“${s30 + s30 + s30}”`
    expect(shown(`林晚笑了笑：${speech}`)).toEqual([`${s30 + s30}（笑了笑）`, s30])
    expect(shown(`${speech}林晚笑了笑。`)).toEqual([s30 + s30, `${s30}（笑了笑。）`])
  })
})

describe('第三人称的叙述被 AI 当成他说的话，改成括号消息', () => {
  const units = splitPieces(splitUnits('林晚眼睛一亮，技能书？她搓了搓手。这可是好东西。天黑了。雨停了。风也停了。'))
  const all = (k: 'd' | 'm', ...ids: number[]) => ids.map((id) => ({ u: [id], k, s: '林晚' }))
  const kinds = (list: typeof units, messages: AiResult['messages']) =>
    mergeResult(list, { characters: [], messages }, [NARRATOR, LINWAN], idMaker()).messages.map((m) => [m.kind, m.text])

  it('写着他自己的名字、开头是"他""她"的改；没写主语的心里话照样是他说的', () => {
    expect(kinds(units, [...all('d', 1, 2, 3), { u: [4, 5, 6], k: 'n' }])).toEqual([
      ['action', '眼睛一亮，技能书？搓了搓手。'],
      ['dialogue', '这可是好东西。'],
      ['narration', '天黑了。雨停了。风也停了。'],
    ])
  })

  it('第一人称里不改："她"可能是别人', () => {
    const mine = splitPieces(splitUnits('我站在门口。她怎么还不来？我有点急。我看了看表。天黑了。'))
    expect(kinds(mine, [...all('m', 1), ...all('d', 2, 3), ...all('m', 4), { u: [5], k: 'n' }])).toEqual([
      ['action', '站在门口。'],
      ['dialogue', '她怎么还不来？我有点急。'],
      ['action', '看了看表。'],
      ['narration', '天黑了。'],
    ])
  })
})

describe('括号里开头的人名、心里话里的引号', () => {
  const chenmo: CharacterRef = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
  const actionOf = (text: string) => {
    const result: AiResult = { characters: [], messages: [{ u: splitUnits(text).map((u) => u.id), k: 'm', s: '陈默' }] }
    return mergeResult(splitUnits(text), result, [NARRATOR, LINWAN, chenmo], idMaker()).messages[0]!.text
  }

  it('AI 没去掉的开头的人名、别名、代词，程序去掉', () => {
    expect(actionOf('陈默离开了王都。')).toBe('离开了王都。')
    expect(actionOf('小默，还是没有说话。')).toBe('还是没有说话。')
    expect(actionOf('他再也不想回去了。')).toBe('再也不想回去了。')
  })

  it('去掉会不通、会弄混的不去', () => {
    for (const text of ['陈默的手在抖。', '他们走了。', '陈默和林晚走了。', '他一开口，陈默就愣住了。', '那天陈默走了。', '林晚看着他走了。', '陈默。']) {
      expect(actionOf(text)).toBe(text)
    }
  })

  it('附在对白后面的动作也一样；AI 改过的文字照用', () => {
    const units = splitUnits('陈默笑了笑：“走吧。”\n陈默点头。')
    const result: AiResult = {
      characters: [],
      messages: [{ u: [1], k: 'm', s: '陈默' }, { u: [2], k: 'd', s: '陈默' }, { u: [3], k: 'm', s: '陈默', t: '陈默点头' }],
    }
    const out = mergeResult(units, result, [NARRATOR, chenmo], idMaker()).messages
    expect(out.map((m) => m.action ?? m.text)).toEqual(['笑了笑', '陈默点头'])
  })

  it('心里的话里引用的词留着引号，整条都是引号里的话的不带', () => {
    const units = splitUnits('真想把「努力就有结果」这句话告诉他。\n「走吧。」')
    const result: AiResult = { characters: [], messages: [{ u: [1, 2, 3], k: 'd', s: '陈默' }, { u: [4], k: 'd', s: '陈默' }] }
    const out = mergeResult(units, result, [NARRATOR, chenmo], idMaker()).messages
    expect(out.map((m) => m.text)).toEqual(['真想把「努力就有结果」这句话告诉他。', '走吧。'])
  })
})

describe('buildRawFallback', () => {
  it('按段落原样发成旁白，引号照原样保留', () => {
    const out = buildRawFallback(splitUnits(EXAMPLE_TEXT), 'n')
    expect(out.map((m) => m.text)).toEqual(EXAMPLE_TEXT.split('\n'))
    expect(out.map((m) => m.unitIds)).toEqual([[1], [2, 3], [4, 5, 6], [7, 8], [9], [10], [11]])
    expect(out.every((m) => m.kind === 'narration' && m.speakerId === 'n')).toBe(true)
  })

  it('超过 80 字的段落拆开', () => {
    const out = buildRawFallback(splitUnits(s30 + s30 + s30), 'n')
    expect(out.map((m) => m.text)).toEqual([s30 + s30, s30])
    expect(out[0]!.unitIds).not.toBe(out[1]!.unitIds)
  })
})
