import { describe, expect, it } from 'vitest'
import type { AiMessage, AiResult } from '../../src/core/ai/protocol'
import { validateResult } from '../../src/core/ai/validate'
import { splitUnits } from '../../src/core/parse/units'
import { EXAMPLE_RESULT, EXAMPLE_TEXT } from './fixtures'

const units = splitUnits(EXAMPLE_TEXT)
const known = ['林晚']
const example = (): AiResult => structuredClone(EXAMPLE_RESULT)
/** 用到第 id 句的那条 */
const using = (r: AiResult, id: number) => r.messages.find((m) => m.u.includes(id))!
const reasonOf = (r: ReturnType<typeof validateResult>) => (r.ok ? '' : r.reason)

describe('validateResult', () => {
  it('设计文档 6.3 的例子通过检查', () => {
    expect(validateResult(units, EXAMPLE_RESULT, known)).toEqual({ ok: true })
  })

  it('加了字', () => {
    const r = example()
    using(r, 10).t = '别怕啊。'
    expect(reasonOf(validateResult(units, r, known))).toContain('加了字或换了字')
  })

  it('换了字', () => {
    const r = example()
    using(r, 10).t = '别慌。'
    expect(reasonOf(validateResult(units, r, known))).toContain('加了字或换了字')
  })

  it('漏了对白', () => {
    const r = example()
    r.messages = r.messages.filter((m) => m.u[0] !== 9)
    expect(reasonOf(validateResult(units, r, known))).toContain('第 9 句是引号里的话，被删掉了')
  })

  it('漏了不挨着对白的叙述', () => {
    const r = example()
    r.messages = r.messages.filter((m) => m.u[0] !== 11)
    expect(reasonOf(validateResult(units, r, known))).toContain('不挨着对白')
  })

  it('挨着对白、但超过 15 字的叙述不能整句删掉', () => {
    const u = splitUnits('“走吧。”他站起来，拍了拍身上的灰，头也不回地走出了门。')
    const r: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '陈默' }] }
    expect(reasonOf(validateResult(u, r, ['陈默']))).toContain('太长，不能整句删掉')
  })

  it('编号顺序乱了', () => {
    const r = example()
    r.messages.reverse()
    expect(reasonOf(validateResult(units, r, known))).toContain('顺序不对')
  })

  it('用了不存在的编号', () => {
    const r = example()
    r.messages[0]!.u = [99]
    expect(reasonOf(validateResult(units, r, known))).toContain('不存在的编号 99')
  })

  it('说话人不存在', () => {
    const r = example()
    using(r, 4).s = '王五'
    expect(reasonOf(validateResult(units, r, known))).toContain('王五')
  })

  it('一处删掉超过 15 个字', () => {
    const u = splitUnits('他走了很久很久很久很久很久很久很久很久，终于到了。')
    const r: AiResult = { characters: [], messages: [{ u: [1], k: 'n', t: '终于到了。' }] }
    expect(reasonOf(validateResult(u, r, []))).toContain('超过 15 个字')
  })

  it('一句可以拆给相邻的几条消息', () => {
    const u = splitUnits('小默叹了口气，没再说话。窗外下起了雨。')
    const r: AiResult = {
      characters: [],
      messages: [
        { u: [1], k: 'm', s: '陈默', t: '叹了口气，没再说话' },
        { u: [1], k: 'n', t: '窗外下起了雨。' },
      ],
    }
    expect(validateResult(u, r, ['陈默'])).toEqual({ ok: true })
  })

  it('同一句不能用两遍', () => {
    const u = splitUnits('小默叹了口气，没再说话。窗外下起了雨。')
    const r: AiResult = {
      characters: [],
      messages: [
        { u: [1], k: 'm', s: '陈默', t: '叹了口气，没再说话' },
        { u: [1], k: 'n' },
      ],
    }
    expect(reasonOf(validateResult(u, r, ['陈默']))).toContain('加了字或换了字')
  })

  it('引号里的字不能删', () => {
    const r = example()
    using(r, 9).t = '我怕。'
    expect(reasonOf(validateResult(units, r, known))).toContain('不能删字')
  })

  it('引号里的话和提示语合成一条时，引号里的字也不能少', () => {
    const merged = (t: string): AiResult => {
      const r = example()
      r.messages.splice(r.messages.indexOf(using(r, 4)), 2, { u: [4, 5, 6], k: 'd', s: '陈默', t })
      return r
    }
    expect(validateResult(units, merged('走吧，天黑了。'), known)).toEqual({ ok: true })
    expect(reasonOf(validateResult(units, merged('天黑了。'), known))).toContain('不能删字')
  })

  it('只有标点的可以直接删掉', () => {
    const u = splitUnits('他走了。\n＊＊＊\n第二天早上，天晴了。')
    const r: AiResult = { characters: [], messages: [{ u: [1], k: 'n' }, { u: [3], k: 'n' }] }
    expect(validateResult(u, r, [])).toEqual({ ok: true })
  })

  it('引号不是对白（只是引用一个词）时，旁边的字不能整句删掉', () => {
    const u = splitUnits('我从来不曾如此感谢「身体能够行动」的状况。')
    const r: AiResult = { characters: [], messages: [{ u: [1, 2], k: 'n' }] }
    expect(reasonOf(validateResult(u, r, []))).toContain('不挨着对白')
  })

  it('引号是对白时，旁边的提示语可以整句删掉', () => {
    const u = splitUnits('“走吧。”他说。')
    const r: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '陈默' }] }
    expect(validateResult(u, r, ['陈默'])).toEqual({ ok: true })
  })

  it('不同段的引号不算挨着', () => {
    const u = splitUnits('“走吧。”\n第二天。')
    const r: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '陈默' }] }
    expect(reasonOf(validateResult(u, r, ['陈默']))).toContain('不挨着对白')
  })

  it('单独一行、以冒号结尾、下一段就是对白的提示语可以整句删掉', () => {
    const u = splitUnits('所以我主动开口：\n“老师，这片田可以收成什么作物？”')
    const r: AiResult = { characters: [], messages: [{ u: [2], k: 'd', s: '鲁迪' }] }
    expect(validateResult(u, r, ['鲁迪'])).toEqual({ ok: true })
  })

  it('以冒号结尾、但下一段不是对白时不能整句删掉', () => {
    const u = splitUnits('他在信上这样写：\n天快亮了。')
    const r: AiResult = { characters: [], messages: [{ u: [2], k: 'n' }] }
    expect(reasonOf(validateResult(u, r, []))).toContain('不挨着对白')
  })

  it('以冒号结尾、下一段的引号 AI 没当成对白时不能整句删掉', () => {
    const u = splitUnits('他在信上这样写：\n“正义”两个字写得很大。')
    const r: AiResult = { characters: [], messages: [{ u: [2, 3], k: 'n' }] }
    expect(reasonOf(validateResult(u, r, []))).toContain('不挨着对白')
  })

  it('以冒号结尾、对白在上一段时不能整句删掉', () => {
    const u = splitUnits('“走吧。”\n他想了想，又补了一句：')
    const r: AiResult = { characters: [], messages: [{ u: [1], k: 'd', s: '陈默' }] }
    expect(reasonOf(validateResult(u, r, ['陈默']))).toContain('不挨着对白')
  })

  it('对话很密、提示语很多的章节不会被误拦', () => {
    const text = Array.from({ length: 30 }, (_, i) => `“第${i}句，”陈默说，“好。”`).join('\n')
    const messages: AiMessage[] = Array.from({ length: 30 }, (_, i) => [
      { u: [3 * i + 1], k: 'd' as const, s: '陈默' },
      { u: [3 * i + 3], k: 'd' as const, s: '陈默' },
    ]).flat()
    expect(validateResult(splitUnits(text), { characters: [], messages }, ['陈默'])).toEqual({ ok: true })
  })

  it('改得只剩标点的不行（原文本来就只有标点的除外）', () => {
    const r = validateResult(splitUnits('陈默点了点头。'), { characters: [], messages: [{ u: [1], k: 'n', t: '。' }] }, [])
    expect(r.ok).toBe(false)
    if (r.ok) return
    expect(r.reason).toContain('只剩标点')
    expect(validateResult(splitUnits('＊＊＊'), { characters: [], messages: [{ u: [1], k: 'n', t: '＊ ＊ ＊' }] }, []).ok).toBe(true)
  })
})
