import { describe, expect, it } from 'vitest'
import { parseAiResult } from '../../src/core/ai/protocol'
import { EXAMPLE_RESULT } from './fixtures'

describe('parseAiResult', () => {
  it('解析设计文档 6.4 的例子', () => {
    expect(parseAiResult(JSON.stringify(EXAMPLE_RESULT))).toEqual({ ok: true, value: EXAMPLE_RESULT })
  })

  it('去掉 ```json 代码块', () => {
    const raw = '```json\n' + JSON.stringify(EXAMPLE_RESULT) + '\n```'
    expect(parseAiResult(raw)).toEqual({ ok: true, value: EXAMPLE_RESULT })
  })

  it('aliases 可以省略；旁白带的 s 忽略', () => {
    const raw = JSON.stringify({ characters: [{ name: '陈默' }], messages: [{ u: [1], k: 'n', s: '陈默' }] })
    expect(parseAiResult(raw)).toEqual({
      ok: true,
      value: { characters: [{ name: '陈默', aliases: [] }], messages: [{ u: [1], k: 'n' }] },
    })
  })

  it('不是 JSON', () => {
    expect(parseAiResult('好的，下面是结果')).toEqual({ ok: false, reason: 'AI 返回的不是 JSON' })
  })

  it('格式不对的都拦下', () => {
    const bad = [
      { messages: [{ u: [], k: 'n' }] }, // u 是空的
      { messages: [{ u: [1], k: 'x' }] }, // k 不认识
      { messages: [{ u: [1], k: 'm' }] }, // 括号消息没有说话人
      { messages: [{ u: [1], k: 'n', a: [2] }] }, // a 只能用在对白上
      { messages: [{ u: [1], k: 'd', at: '笑了笑' }] }, // 有 at 没有 a
      { messages: [{ u: [1.5], k: 'n' }] }, // 编号不是整数
      { characters: [{ aliases: ['小默'] }], messages: [] }, // 人物没有名字
      { characters: [] }, // 没有 messages
    ]
    for (const b of bad) expect(parseAiResult(JSON.stringify(b)).ok).toBe(false)
  })
})
