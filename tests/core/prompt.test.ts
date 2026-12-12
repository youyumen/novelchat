import { describe, expect, it } from 'vitest'
import { interpretReply } from '../../src/core/ai/interpret'
import { buildUserPrompt, FIRST_PERSON_EXAMPLE, PROMPT_EXAMPLE, SYSTEM_PROMPT } from '../../src/core/ai/prompt'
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
    expect(buildUserPrompt([NARRATOR], [], splitUnits('甲。'), '小块 1 不挨着对白，不能整块删掉')).toBe(
      '【人物表】\n（还没有）\n\n【原文】\n[1] 甲。\n\n【上次的问题】\n上一次的结果没通过程序检查：小块 1 不挨着对白，不能整块删掉。这次改正它：改不好的小块，原样作为旁白（"k":"n"，不写 t）就行。其他照原来的规则输出这一批。',
    )
  })
})

describe('SYSTEM_PROMPT', () => {
  it('里面的例子能通过程序检查', () => {
    const r = interpretReply(PROMPT_EXAMPLE.reply, splitUnits(PROMPT_EXAMPLE.source), [NARRATOR, LINWAN], () => 'c2')
    expect(r.ok).toBe(true)
  })

  it('第一人称的例子也能通过程序检查', () => {
    const r = interpretReply(FIRST_PERSON_EXAMPLE.reply, splitUnits(FIRST_PERSON_EXAMPLE.source), [NARRATOR, LINWAN], () => 'c2')
    expect(r.ok).toBe(true)
    if (r.ok) expect(r.restored).toEqual([])
  })

  it('带着例子的输入和输出，要求只输出 JSON', () => {
    expect(SYSTEM_PROMPT).toContain(PROMPT_EXAMPLE.input)
    expect(SYSTEM_PROMPT).toContain(PROMPT_EXAMPLE.reply)
    expect(SYSTEM_PROMPT).toContain(FIRST_PERSON_EXAMPLE.input)
    expect(SYSTEM_PROMPT).toContain(FIRST_PERSON_EXAMPLE.reply)
    expect(SYSTEM_PROMPT).toContain('只输出一个 JSON 对象')
  })
})
