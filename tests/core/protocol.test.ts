import { describe, expect, it } from 'vitest'
import { parseAiResult, parseLoose } from '../../src/core/ai/protocol'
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

  it('title（用称呼当名字）只认 true，别的值当没写', () => {
    const raw = JSON.stringify({
      characters: [{ name: '少年', title: true }, { name: '老周', title: 'true' }, { name: '王五', title: null }],
      messages: [],
    })
    expect(parseAiResult(raw)).toEqual({
      ok: true,
      value: {
        characters: [
          { name: '少年', aliases: [], title: true },
          { name: '老周', aliases: [] },
          { name: '王五', aliases: [] },
        ],
        messages: [],
      },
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

  it('前后有说明文字时，取出中间的 JSON', () => {
    const raw = '好的，结果如下：\n' + JSON.stringify(EXAMPLE_RESULT) + '\n以上。'
    expect(parseAiResult(raw)).toEqual({ ok: true, value: EXAMPLE_RESULT })
  })

  it('值是 null 的字段当成没给', () => {
    const raw = JSON.stringify({ characters: null, messages: [{ u: [1], k: 'd', s: null, a: null, t: null, at: null }] })
    expect(parseAiResult(raw)).toEqual({ ok: true, value: { characters: [], messages: [{ u: [1], k: 'd' }] } })
  })
})

describe('parseLoose', () => {
  it('合格的结果读出来一样', () => {
    expect(parseLoose(JSON.stringify(EXAMPLE_RESULT))).toEqual(EXAMPLE_RESULT)
  })

  it('没写完的、坏了的那条跳过，别的留下', () => {
    const raw = '{"characters":[{"name":"老者","aliases":["老头"],"title":true}],"messages":[{"u":[1],"k":"n"},{"u":[2] "k":"n"},{"u":[3],"k":"d","s":"老者"},{"u":[4],"k":"d","t":"没写'
    expect(parseLoose(raw)).toEqual({
      characters: [{ name: '老者', aliases: ['老头'], title: true }],
      messages: [{ u: [1], k: 'n' }, { u: [3], k: 'd', s: '老者' }],
    })
  })

  it('文字里的英文引号没转义：不要这段文字，别的字段留着', () => {
    expect(parseLoose('{"messages":[{"u":[1],"k":"d","s":"林晚","t":"他说"走吧"。","a":[2],"at":"笑"着"}]}')).toEqual({
      characters: [],
      messages: [{ u: [1], k: 'd', s: '林晚', a: [2] }],
    })
  })

  it('字段不对的能改就改：多写的 at、a 不要，没有说话人的括号消息当旁白、用原文', () => {
    const messages = [{ u: [1], k: 'm', s: '保罗', t: '问道', at: '问道' }, { u: [2], k: 'm', t: '笑了' }, { u: [3], k: 'x' }, { u: [], k: 'n' }]
    expect(parseLoose(JSON.stringify({ messages }))?.messages).toEqual([{ u: [1], k: 'm', s: '保罗', t: '问道' }, { u: [2], k: 'n' }])
  })

  it('一条都读不出来返回 null', () => {
    expect(parseLoose('抱歉，我无法处理')).toBeNull()
    expect(parseLoose('{"characters":[{"name":"林晚"}],"messages":[]}')).toBeNull()
  })
})
