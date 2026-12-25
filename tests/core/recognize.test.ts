import { describe, expect, it } from 'vitest'
import type { AiCharacter, AiMessage } from '../../src/core/ai/protocol'
import type { Problem } from '../../src/core/ai/prompt'
import { readReply, recognize, type Answer, type Ask } from '../../src/core/ai/recognize'
import type { Unit } from '../../src/core/model'
import { splitUnits } from '../../src/core/parse/units'
import { EXAMPLE_RESULT, EXAMPLE_TEXT, LINWAN, NARRATOR } from './fixtures'

const json = (messages: AiMessage[], characters: AiCharacter[] = []) => JSON.stringify({ characters, messages })

describe('readReply', () => {
  const units = splitUnits(EXAMPLE_TEXT)

  it('合格的（包在代码块里）照用', () => {
    const raw = '```json\n' + JSON.stringify(EXAMPLE_RESULT) + '\n```'
    expect(readReply(raw, units, [NARRATOR, LINWAN])).toEqual({ ok: true, result: EXAMPLE_RESULT, fixed: [] })
  })

  it('读不出消息', () => {
    expect(readReply('抱歉，我无法处理', units, [NARRATOR, LINWAN])).toEqual({ ok: false, reason: 'AI 返回的不是 JSON' })
  })

  it('一条不合格：只改那一条，给出原因', () => {
    const bad = structuredClone(EXAMPLE_RESULT)
    bad.messages[9]!.t = '哭了'
    const r = readReply(JSON.stringify(bad), units, [NARRATOR, LINWAN])
    if (!r.ok) throw new Error(r.reason)
    expect(r.reason).toContain('加了字或换了字')
    expect(r.fixed).toEqual([])
    expect(r.result.messages).toEqual([...EXAMPLE_RESULT.messages.slice(0, 9), { u: [11], k: 'm', s: '陈默' }])
  })

  it('JSON 坏了一处（文字里的英文引号没转义）：别的照用，坏的那条用原文', () => {
    const u = splitUnits('“走吧。”\n林晚说这叫"正义"。\n“好。”')
    const raw = '{"characters":[],"messages":[{"u":[1],"k":"d","s":"林晚"},{"u":[2,3,4],"k":"m","s":"林晚","t":"说这叫"正义"。"},{"u":[5],"k":"d","s":"林晚"}]}'
    expect(readReply(raw, u, [NARRATOR, LINWAN])).toMatchObject({
      ok: true,
      result: { messages: [{ u: [1], k: 'd', s: '林晚' }, { u: [2, 3, 4], k: 'm', s: '林晚' }, { u: [5], k: 'd', s: '林晚' }] },
      fixed: [],
    })
  })

  it('已有人物的别名也算认识的说话人', () => {
    const chenmo = { id: 'c9', name: '陈默', aliases: ['小默'], isNarrator: false }
    const r = readReply(json([{ u: [1], k: 'd', s: '小默' }]), splitUnits('“走吧。”'), [NARRATOR, chenmo])
    expect(r).toMatchObject({ ok: true, result: { characters: [] } })
  })
})

describe('recognize', () => {
  type Call = { ids: number[]; context: number[]; found: string[]; problem: Problem | undefined }
  /** 假的 AI：看这次要处理的小块决定怎么答 */
  function fake(answer: (units: Unit[], call: number) => Answer | string) {
    const calls: Call[] = []
    const ask: Ask = async (context, units, found, problem) => {
      calls.push({ ids: units.map((u) => u.id), context: context.map((u) => u.id), found: found.map((c) => c.name), problem })
      const a = answer(units, calls.length)
      return typeof a === 'string' ? { type: 'reply', content: a, characters: [NARRATOR, LINWAN] } : a
    }
    return { ask, calls }
  }
  const good = (units: Unit[], characters: AiCharacter[] = []) => json(units.map((u) => ({ u: [u.id], k: 'd', s: '林晚' })), characters)
  /** 40 段，每段 20 字 */
  const LONG = splitUnits(Array.from({ length: 40 }, (_, i) => `“${String(i).padStart(2, '0')}${'字'.repeat(17)}。”`).join('\n'))
  const NARRATED = splitUnits(Array.from({ length: 30 }, (_, i) => `林晚走了第${i}步。`).join('\n'))

  it('合格的只问一次', async () => {
    const { ask, calls } = fake((u) => good(u))
    expect(await recognize(ask, LONG, [])).toMatchObject({ type: 'ok', raw: false })
    expect(calls).toHaveLength(1)
  })

  it('错得少：程序修好就用，不再问', async () => {
    const { ask, calls } = fake((u) => good(u.slice(1)))
    const r = await recognize(ask, LONG, [])
    expect(calls).toHaveLength(1)
    expect(r.type === 'ok' && r.result.messages.slice(0, 2)).toEqual([{ u: [1], k: 'd' }, { u: [2], k: 'd', s: '林晚' }])
  })

  it('错得多：带着原因再问一次', async () => {
    const { ask, calls } = fake((u, n) => (n === 1 ? good(u.slice(10)) : good(u)))
    const r = await recognize(ask, LONG, [])
    expect(calls.map((c) => c.problem)).toEqual([undefined, { reason: '第 1 句是引号里的话，被删掉了' }])
    expect(r.type === 'ok' && r.result.messages.every((m) => m.s === '林晚')).toBe(true)
  })

  it('几乎都留给了旁白：提醒它再问一次，用留给旁白少的那次', async () => {
    const lazy = (u: Unit[]) => json(u.map((x) => ({ u: [x.id], k: 'n' })))
    const better = (u: Unit[]) => json(u.map((x) => ({ u: [x.id], k: 'm', s: '林晚' })))
    const first = fake((u, n) => (n === 1 ? lazy(u) : better(u)))
    const r = await recognize(first.ask, NARRATED, [])
    expect(first.calls.map((c) => c.problem)).toEqual([undefined, { narration: 30, total: 30 }])
    expect(r.type === 'ok' && r.result.messages.every((m) => m.k === 'm')).toBe(true)

    // 真的都是旁白：再问一次还是这样，就用它，不会一直问
    const always = fake(lazy)
    expect(await recognize(always.ask, NARRATED, [])).toMatchObject({ type: 'ok', raw: false })
    expect(always.calls).toHaveLength(2)
  })

  it('再问一次反而更差：用第一次的', async () => {
    const { ask } = fake((u, n) => (n === 1 ? json(u.map((x, i) => (i < 4 ? { u: [x.id], k: 'm', s: '林晚' } : { u: [x.id], k: 'n' }))) : json(u.map((x) => ({ u: [x.id], k: 'n' })))))
    const r = await recognize(ask, NARRATED, [])
    expect(r.type === 'ok' && r.result.messages.filter((m) => m.k === 'm')).toHaveLength(4)
  })

  it('两次都读不出来：对半拆开问，后半段带上参考和前半段认出来的人物', async () => {
    const { ask, calls } = fake((u, n) => (n <= 2 ? '不是 JSON' : good(u, u[0]!.id === 1 ? [{ name: '陈默', aliases: [] }] : [])))
    const r = await recognize(ask, LONG, [])
    expect(calls.map((c) => [c.ids[0], c.ids.length])).toEqual([[1, 40], [1, 40], [1, 20], [21, 20]])
    expect(calls[3]).toMatchObject({ context: [16, 17, 18, 19, 20], found: ['陈默'] })
    expect(r).toMatchObject({ type: 'ok', raw: false, result: { characters: [{ name: '陈默' }] } })
    expect(r.type === 'ok' && r.result.messages.map((m) => m.u[0])).toEqual(LONG.map((u) => u.id))
  })

  it('被截断：马上拆开，不原样再问', async () => {
    const { ask, calls } = fake((u) => (u.length === 40 ? { type: 'truncated' } : good(u)))
    expect(await recognize(ask, LONG, [])).toMatchObject({ type: 'ok', raw: false })
    expect(calls).toHaveLength(3)
  })

  it('内容被拒：拆到只剩那一小段才按原文发，别的照常', async () => {
    const { ask } = fake((u) => (u.some((x) => x.id === 3) ? { type: 'refused' } : good(u)))
    const r = await recognize(ask, LONG, [])
    if (r.type !== 'ok') throw new Error(r.type)
    expect(r.raw).toBe(false)
    expect(r.result.messages.filter((m) => m.k === 'n').map((m) => m.u[0])).toEqual(Array.from({ length: 20 }, (_, i) => i + 1))
    expect(r.result.messages.filter((m) => m.s === '林晚')).toHaveLength(20)
  })

  it('被拒的是上一段带过来的参考：去掉参考再问，不拆', async () => {
    const contexts: number[] = []
    const ask: Ask = async (context, units) => {
      contexts.push(context.length)
      return context.length > 0 ? { type: 'refused' } : { type: 'reply', content: good(units), characters: [LINWAN] }
    }
    expect(await recognize(ask, LONG.slice(5), LONG.slice(0, 5))).toMatchObject({ type: 'ok', raw: false })
    expect(contexts).toEqual([5, 0])
  })

  it('全都用不了：整批都是原文', async () => {
    const { ask } = fake(() => '不是 JSON')
    expect(await recognize(ask, LONG, [])).toMatchObject({ type: 'ok', raw: true })
  })

  it('一开始就超过 8000 字（比如整章只有一段）：不问，直接拆开问', async () => {
    const long = splitUnits(Array.from({ length: 24 }, (_, i) => `“${String(i).padStart(2, '0')}${'字'.repeat(397)}。”`).join(''))
    const { ask, calls } = fake((u) => good(u))
    const r = await recognize(ask, long, [])
    expect(calls.map((c) => [c.ids[0], c.ids.length])).toEqual([[1, 12], [13, 12]])
    expect(r).toMatchObject({ type: 'ok', raw: false })
    expect(r.type === 'ok' && r.result.messages.map((m) => m.u[0])).toEqual(long.map((u) => u.id))
  })

  it('拆开以后连不上、书删了：整批停下', async () => {
    const stopped: Answer = { type: 'stopped', error: { kind: 'network' } }
    for (const end of [stopped, { type: 'gone' } as const]) {
      const { ask } = fake((u, n) => (n === 1 ? { type: 'truncated' } : n === 2 ? good(u) : end))
      expect(await recognize(ask, LONG, [])).toEqual(end)
    }
  })
})
