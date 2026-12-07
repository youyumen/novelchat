import { describe, expect, it } from 'vitest'
import type { AiResult } from '../../src/core/ai/protocol'
import { restoreMissing } from '../../src/core/ai/restore'
import { validateResult } from '../../src/core/ai/validate'
import { splitUnits } from '../../src/core/parse/units'

const say = (u: number, s = '陈默') => ({ u: [u], k: 'd' as const, s })
const narrate = (...u: number[]) => ({ u, k: 'n' as const })

describe('restoreMissing', () => {
  it('漏掉的叙述块按原文补成旁白，放回原来的位置', () => {
    const units = splitUnits('“走吧。”\n第二天。\n“好。”')
    const result: AiResult = { characters: [], messages: [say(1), say(3, '林晚')] }
    const r = restoreMissing(units, result)
    expect(r.restored).toEqual([2])
    expect(r.result.messages).toEqual([say(1), narrate(2), say(3, '林晚')])
    expect(validateResult(units, r.result, ['陈默', '林晚'])).toEqual({ ok: true })
  })

  it('漏在最前面、最后面的也补；挨着的几块各补一条', () => {
    const units = splitUnits('天黑了。\n“走吧。”\n他们走了。\n路很长。')
    const r = restoreMissing(units, { characters: [], messages: [say(2)] })
    expect(r.restored).toEqual([1, 3, 4])
    expect(r.result.messages).toEqual([narrate(1), say(2), narrate(3), narrate(4)])
  })

  it('超过 15 字的大段叙述也补回来', () => {
    const long = '屋里很安静，只听得见窗外的风声和远处偶尔传来的狗叫。'
    const units = splitUnits(`“走吧。”\n${long}`)
    const r = restoreMissing(units, { characters: [], messages: [say(1)] })
    expect(r.result.messages).toEqual([say(1), narrate(2)])
  })

  it('能删的提示语、只有标点的小块不补', () => {
    const units = splitUnits('“走吧。”他说。\n＊＊＊\n所以我开口：\n“好。”')
    const result: AiResult = { characters: [], messages: [say(1), say(5, '林晚')] }
    const r = restoreMissing(units, result)
    expect(r.restored).toEqual([])
    expect(r.result.messages).toEqual(result.messages)
  })

  it('漏掉的对白不补：说话人要 AI 来定', () => {
    const units = splitUnits('“走吧。”\n“好。”')
    const r = restoreMissing(units, { characters: [], messages: [say(1)] })
    expect(r.restored).toEqual([])
    expect(validateResult(units, r.result, ['陈默']).ok).toBe(false)
  })

  it('夹在一条消息用到的小块中间的不补，交给检查拦下', () => {
    const units = splitUnits('甲走了。\n乙来了。\n丙笑了。')
    const r = restoreMissing(units, { characters: [], messages: [narrate(1, 3)] })
    expect(r.restored).toEqual([])
    expect(validateResult(units, r.result, []).ok).toBe(false)
  })

  it('不改传进来的结果', () => {
    const units = splitUnits('“走吧。”\n第二天。')
    const result: AiResult = { characters: [], messages: [say(1)] }
    const copy = structuredClone(result)
    restoreMissing(units, result)
    expect(result).toEqual(copy)
  })
})
