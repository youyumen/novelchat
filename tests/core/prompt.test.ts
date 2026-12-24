import { describe, expect, it } from 'vitest'
import { buildUserPrompt, FIRST_PERSON_EXAMPLE, FOLLOWING_EXAMPLE, PROMPT_EXAMPLE, SYSTEM_PROMPT } from '../../src/core/ai/prompt'
import { readReply } from '../../src/core/ai/recognize'
import { splitUnits } from '../../src/core/parse/units'
import { LINWAN, NARRATOR } from './fixtures'

describe('buildUserPrompt', () => {
  it('人物表、参考、原文三部分；每块一行带编号，引号照原样，段落之间空一行', () => {
    const units = splitUnits('林晚推开门。\n“走吧，”陈默说，“天黑了。”')
    const chenmo = { id: 'c2', name: '陈默', aliases: ['小默', '陈先生'], isNarrator: false }
    expect(buildUserPrompt([NARRATOR, LINWAN, chenmo], units.slice(0, 1), units.slice(1))).toBe(
      [
        '【人物表】',
        '林晚',
        '陈默（别名：小默、陈先生）',
        '',
        '【参考】（上一批最后几块，只看不输出）',
        '[1] 林晚推开门。',
        '',
        '【原文】',
        '[2] “走吧，”',
        '[3] 陈默说，',
        '[4] “天黑了。”',
      ].join('\n'),
    )
  })

  it('还没有人物、也没有参考块时', () => {
    expect(buildUserPrompt([NARRATOR], [], splitUnits('甲。\n乙。'))).toBe('【人物表】\n（还没有）\n\n【原文】\n[1] 甲。\n\n[2] 乙。')
  })

  it('重试时在最后写上上次没通过检查的原因', () => {
    expect(buildUserPrompt([NARRATOR], [], splitUnits('甲。'), { reason: '小块 1 不挨着对白，不能整块删掉' })).toBe(
      '【人物表】\n（还没有）\n\n【原文】\n[1] 甲。\n\n【上次的问题】\n上一次的结果没通过程序检查：小块 1 不挨着对白，不能整块删掉。这次改正它：改不好的小块，原样作为旁白（"k":"n"，不写 t）就行。其他照原来的规则输出这一批。',
    )
  })
})

it('几乎都留给了旁白，再问时告诉 AI 有多少条', () => {
  const prompt = buildUserPrompt([NARRATOR], [], splitUnits('甲。'), { narration: 164, total: 169 })
  expect(prompt).toContain('【上次的问题】\n上一次 169 条消息里有 164 条是旁白，太多了。')
})

describe('SYSTEM_PROMPT', () => {
  it('里面的例子都能通过程序检查，不用修', () => {
    for (const { source, reply } of [PROMPT_EXAMPLE, FOLLOWING_EXAMPLE, FIRST_PERSON_EXAMPLE]) {
      expect(readReply(reply, splitUnits(source), [NARRATOR, LINWAN])).toEqual({ ok: true, result: JSON.parse(reply), fixed: [] })
    }
  })

  it('带着例子的输入和输出，要求只输出 JSON', () => {
    for (const { input, reply } of [PROMPT_EXAMPLE, FOLLOWING_EXAMPLE, FIRST_PERSON_EXAMPLE]) {
      expect(SYSTEM_PROMPT).toContain(input)
      expect(SYSTEM_PROMPT).toContain(reply)
    }
    expect(SYSTEM_PROMPT).toContain('只输出一个 JSON 对象')
  })
})
