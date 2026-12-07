import { describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { DEFAULT_AI, type AiError, type AiSettings, type ChatResult } from '../../src/core/ai/chat'
import { addCard } from '../../src/db/cards'
import { addUsage, getSettings } from '../../src/db/settings'
import type { ProcessorEvent } from '../../src/engine/processor'
import { makeSettings } from '../../src/stores/settings'
import { freshDb } from '../engine/helpers'

class FakeProcessor {
  error: AiError | null = null
  resumes = 0
  private readonly listeners = new Set<(event: ProcessorEvent) => void>()
  resume() {
    this.resumes++
  }
  onChange(listener: (event: ProcessorEvent) => void) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  fail(error: AiError | null) {
    this.error = error
    for (const l of this.listeners) l({ type: 'status' })
  }
}

const KIMI = { baseUrl: 'https://api.moonshot.cn/v1', apiKey: 'sk-kimi', model: 'kimi-k2' }

function setup(reply: ChatResult = { ok: true, content: '好的', tokens: 1 }) {
  const db = freshDb()
  const processor = new FakeProcessor()
  const tested: AiSettings[] = []
  const scope = effectScope()
  const store = scope.run(() =>
    makeSettings({ db, processor, test: async (ai) => (tested.push(ai), reply), now: () => 500 }),
  )!
  return { db, processor, tested, scope, store }
}

describe('settings store', () => {
  it('没有卡时是默认的 DeepSeek（Key 空着）；读出存的用量', async () => {
    const { db, store } = setup()
    await addUsage(db, 1234)
    await store.load()
    expect(store.cards.value).toEqual([])
    expect(store.activeId.value).toBeNull()
    expect(store.ai.value).toEqual(DEFAULT_AI)
    expect(store.usageTokens.value).toBe(1234)
  })

  it('加第一张卡：去掉空白，地址和模型空着用默认的；它就是正在用的，接着处理', async () => {
    const { db, processor, store } = setup()
    const id = await store.add({ baseUrl: '  ', apiKey: ' sk-1 ', model: '' })
    expect((await getSettings(db)).cards).toEqual([{ id, ...DEFAULT_AI, apiKey: 'sk-1', addedAt: 500 }])
    expect(store.activeId.value).toBe(id)
    expect(store.ai.value).toEqual({ ...DEFAULT_AI, apiKey: 'sk-1' })
    expect(processor.resumes).toBe(1)
  })

  it('加第二张卡：不顶替正在用的，不用接着处理；列表里排在后面', async () => {
    const { processor, store } = setup()
    const a = await store.add({ ...DEFAULT_AI, apiKey: 'sk-1' })
    const b = await store.add({ ...KIMI })
    expect(store.activeId.value).toBe(a)
    expect(store.cards.value.map((c) => c.id)).toEqual([a, b])
    expect(processor.resumes).toBe(1)
  })

  it('优先使用：换成这张，排到第一张，接着处理', async () => {
    const { processor, store } = setup()
    const a = await store.add({ ...DEFAULT_AI, apiKey: 'sk-1' })
    const b = await store.add({ ...KIMI })
    await store.use(b)
    expect(store.activeId.value).toBe(b)
    expect(store.ai.value).toEqual(KIMI)
    expect(store.cards.value.map((c) => c.id)).toEqual([b, a])
    expect(processor.resumes).toBe(2)
  })

  it('改卡：改正在用的接着处理；改没在用的不用', async () => {
    const { processor, store } = setup()
    const a = await store.add({ ...DEFAULT_AI, apiKey: 'sk-1' })
    const b = await store.add({ ...KIMI })
    await store.update(b, { ...KIMI, model: ' kimi-k2.5 ' })
    expect(store.cards.value[1]!.model).toBe('kimi-k2.5')
    expect(processor.resumes).toBe(1)
    await store.update(a, { ...DEFAULT_AI, apiKey: 'sk-2' })
    expect(store.ai.value.apiKey).toBe('sk-2')
    expect(processor.resumes).toBe(2)
  })

  it('解除绑定：删正在用的，下一张顶上并接着处理；删光了 Key 是空的', async () => {
    const { db, processor, store } = setup()
    const a = await store.add({ ...DEFAULT_AI, apiKey: 'sk-1' })
    const b = await store.add({ ...KIMI })
    await store.remove(a)
    expect(store.activeId.value).toBe(b)
    expect(processor.resumes).toBe(2)
    await store.remove(b)
    expect(store.cards.value).toEqual([])
    expect(store.ai.value).toEqual(DEFAULT_AI)
    expect(processor.resumes).toBe(3)
    expect((await getSettings(db)).activeCardId).toBeNull()
  })

  it('load 读出数据库里已有的卡（比如升级来的）', async () => {
    const { db, store } = setup()
    const id = await addCard(db, KIMI, 1)
    await store.load()
    expect(store.activeId.value).toBe(id)
    expect(store.ai.value).toEqual(KIMI)
  })

  it('连不上的原因跟着预处理变；取消订阅以后不再变', () => {
    const { processor, scope, store } = setup()
    expect(store.error.value).toBeNull()
    processor.fail({ kind: 'auth' })
    expect(store.error.value).toEqual({ kind: 'auth' })
    scope.stop()
    processor.fail(null)
    expect(store.error.value).toEqual({ kind: 'auth' })
  })

  it('测试连接用输入框里的值（去掉空白），不用先保存', async () => {
    const { db, tested, store } = setup({ ok: false, error: { kind: 'auth', message: 'bad key' } })
    expect(await store.test({ baseUrl: 'https://x.com ', apiKey: ' k ', model: 'm' })).toEqual({ ok: false, error: { kind: 'auth', message: 'bad key' } })
    expect(tested).toEqual([{ baseUrl: 'https://x.com', apiKey: 'k', model: 'm' }])
    expect((await getSettings(db)).cards).toEqual([])
  })
})
