import { describe, expect, it } from 'vitest'
import { interpretReply } from '../../src/core/ai/interpret'
import { splitUnits } from '../../src/core/parse/units'
import { EXAMPLE_RESULT, EXAMPLE_TEXT, LINWAN, NARRATOR } from './fixtures'

const units = splitUnits(EXAMPLE_TEXT)
const newId = () => 'c2'

describe('interpretReply', () => {
  it('从原文到消息：切小块 → AI 返回（包在代码块里）→ 检查 → 合并', () => {
    const raw = '```json\n' + JSON.stringify(EXAMPLE_RESULT) + '\n```'
    const r = interpretReply(raw, units, [NARRATOR, LINWAN], newId)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.output.messages).toHaveLength(8)
    expect(r.output.newCharacters.map((c) => c.name)).toEqual(['陈默'])
  })

  it('不是 JSON', () => {
    expect(interpretReply('抱歉，我无法处理', units, [NARRATOR, LINWAN], newId)).toEqual({ ok: false, reason: 'AI 返回的不是 JSON' })
  })

  it('没通过检查时给出原因', () => {
    const bad = structuredClone(EXAMPLE_RESULT)
    bad.messages[6]!.t = '别怕啊。'
    const r = interpretReply(JSON.stringify(bad), units, [NARRATOR, LINWAN], newId)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.reason).toContain('加了字或换了字')
  })

  it('已有人物的别名也算认识的说话人', () => {
    const chenmo = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
    const raw = JSON.stringify({ characters: [], messages: [{ u: [1], k: 'd', s: '小默' }] })
    const r = interpretReply(raw, splitUnits('“走吧。”'), [NARRATOR, chenmo], newId)
    expect(r.ok && r.output.messages[0]!.speakerId).toBe('c9')
  })

  it('旁白的名字不能当说话人', () => {
    const raw = JSON.stringify({ characters: [], messages: [{ u: [1], k: 'd', s: NARRATOR.name }] })
    const r = interpretReply(raw, splitUnits('“走吧。”'), [NARRATOR, LINWAN], newId)
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.reason).toContain('不在人物表里')
  })

  it('漏掉的叙述块补成旁白，这一批照样合格', () => {
    const raw = JSON.stringify({ characters: [], messages: [{ u: [1], k: 'd', s: '林晚' }] })
    const r = interpretReply(raw, splitUnits('“走吧。”\n第二天。'), [NARRATOR, LINWAN], newId)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.restored).toEqual([2])
    expect(r.output.messages.map((m) => [m.kind, m.text, m.speakerId])).toEqual([
      ['dialogue', '走吧。', LINWAN.id],
      ['narration', '第二天。', NARRATOR.id],
    ])
  })

  it('先检查再合并：用了这一批以外的小块，返回失败而不是出错', () => {
    const batch = units.filter((u) => u.id <= 3)
    const raw = JSON.stringify({ characters: [], messages: [{ u: [1], k: 'n' }, { u: [2], k: 'd', a: [3] }, { u: [4], k: 'd' }] })
    expect(interpretReply(raw, batch, [NARRATOR, LINWAN], newId)).toEqual({ ok: false, reason: '第 3 条用了不存在的小块 4' })
  })
})
