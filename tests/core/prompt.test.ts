import { describe, expect, it } from 'vitest'
import { buildUserPrompt, FIRST_PERSON_EXAMPLE, narrationPerson, PARAGRAPH_EXAMPLE, PROMPT_EXAMPLE, SYSTEM_PROMPT } from '../../src/core/ai/prompt'
import { readReply } from '../../src/core/ai/recognize'
import { splitPieces } from '../../src/core/parse/pieces'
import { splitUnits } from '../../src/core/parse/units'
import { LINWAN, NARRATOR } from './fixtures'

describe('buildUserPrompt', () => {
  it('章节、人物表、参考、原文几部分；每句一行带编号，引号照原样，段落之间空一行', () => {
    const units = splitUnits('林晚推开门。\n“走吧，”陈默说，“天黑了。”')
    const chenmo = { id: 'c2', name: '陈默', aliases: ['小默', '陈先生'], isNarrator: false }
    expect(buildUserPrompt('第一章 夜', [NARRATOR, LINWAN, chenmo], units.slice(0, 1), units.slice(1))).toBe(
      [
        '【章节】',
        '第一章 夜',
        '',
        '【人物表】',
        '林晚',
        '陈默（别名：小默、陈先生）',
        '',
        '【参考】（上一批最后几句，只看不输出）',
        '[1] 林晚推开门。',
        '',
        '【原文】',
        '[2] “走吧，”',
        '[3] 陈默说，',
        '[4] “天黑了。”',
      ].join('\n'),
    )
  })

  it('还没有人物、也没有参考时', () => {
    expect(buildUserPrompt('序', [NARRATOR], [], splitUnits('甲。\n乙。'))).toBe('【章节】\n序\n\n【人物表】\n（还没有）\n\n【原文】\n[1] 甲。\n\n[2] 乙。')
  })

  it('看得出是第几人称就写上', () => {
    const third = buildUserPrompt('序', [NARRATOR], [], splitPieces(splitUnits('天黑了。林晚收起伞。她站了一会儿。门开了。她笑了笑。')))
    expect(third).toContain('【人物表】\n（还没有）\n\n【人称】\n第三人称（叙述里没有"我"）\n\n【原文】')
    const first = buildUserPrompt('序', [NARRATOR], [], splitPieces(splitUnits('天黑了。我收起伞。她站了一会儿。门开了。她笑了笑。')))
    expect(first).toContain('【人称】\n第一人称（叙述里说"我"）')
  })

  it('重试时在最后写上上次没通过检查的原因', () => {
    expect(buildUserPrompt('序', [NARRATOR], [], splitUnits('甲。'), { reason: '第 1 句不挨着对白，不能整句删掉' })).toBe(
      '【章节】\n序\n\n【人物表】\n（还没有）\n\n【原文】\n[1] 甲。\n\n【上次的问题】\n上一次的结果没通过程序检查：第 1 句不挨着对白，不能整句删掉。这次改正它：改不好的句子，原样作为旁白（"k":"n"，不写 t）就行。其他照原来的规则输出这一批。',
    )
  })
})

it('几乎都留给了旁白，再问时告诉 AI 有多少条', () => {
  const prompt = buildUserPrompt('序', [NARRATOR], [], splitUnits('甲。'), { narration: 164, total: 169 })
  expect(prompt).toContain('【上次的问题】\n上一次 169 条消息里有 164 条是旁白，太多了。')
})

describe('narrationPerson：叙述是第几人称', () => {
  const of = (text: string) => narrationPerson(splitPieces(splitUnits(text)))

  it('叙述里没有"我"是第三人称，引号里的"我"不算', () => {
    expect(of('天黑了。林晚收起伞。“我来了。”她站了一会儿。门开了。她笑了笑。')).toBe('third')
  })

  it('带"我"的句子够多才算第一人称；只有零星一两句（多半是心里的话）、句子太少的说不准', () => {
    expect(of('天黑了。我收起伞。门开了。她笑了笑。雨停了。')).toBe('first')
    expect(of(`我怎么这么倒霉？${'天黑了。'.repeat(20)}`)).toBeUndefined()
    expect(of('天黑了。林晚收起伞。')).toBeUndefined()
  })
})

describe('SYSTEM_PROMPT', () => {
  it('里面的例子都能通过程序检查，不用修', () => {
    for (const { source, reply } of [PROMPT_EXAMPLE, PARAGRAPH_EXAMPLE, FIRST_PERSON_EXAMPLE]) {
      expect(readReply(reply, splitPieces(splitUnits(source)), [NARRATOR, LINWAN])).toEqual({ ok: true, result: JSON.parse(reply), fixed: [] })
    }
  })

  it('带着例子的输入和输出，要求只输出 JSON', () => {
    for (const { input, reply } of [PROMPT_EXAMPLE, PARAGRAPH_EXAMPLE, FIRST_PERSON_EXAMPLE]) {
      expect(SYSTEM_PROMPT).toContain(input)
      expect(SYSTEM_PROMPT).toContain(reply)
    }
    expect(SYSTEM_PROMPT).toContain('只输出一个 JSON 对象')
  })
})
