import { describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { DEFAULT_AI, type AiError, type AiSettings, type ChatResult } from '../../src/core/ai/chat'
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

function setup(reply: ChatResult = { ok: true, content: '好的', tokens: 1 }) {
  const db = freshDb()
  const processor = new FakeProcessor()
  const tested: AiSettings[] = []
  const scope = effectScope()
  const store = scope.run(() =>
    makeSettings({ db, processor, test: async (ai) => (tested.push(ai), reply) }),
  )!
  return { db, processor, tested, scope, store }
}

describe('settings store', () => {
  it('没存过时是默认的 DeepSeek；读出存的用量', async () => {
    const { db, store } = setup()
    await addUsage(db, 1234)
    await store.load()
    expect(store.ai.value).toEqual(DEFAULT_AI)
    expect(store.usageTokens.value).toBe(1234)
  })

  it('保存：去掉空白，地址和模型空着用默认的；存好以后接着处理', async () => {
    const { db, processor, store } = setup()
    await store.save({ baseUrl: '  ', apiKey: ' sk-1 ', model: '' })
    expect((await getSettings(db)).ai).toEqual({ ...DEFAULT_AI, apiKey: 'sk-1' })
    expect(store.ai.value.apiKey).toBe('sk-1')
    expect(processor.resumes).toBe(1)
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
    expect((await getSettings(db)).ai).toEqual(DEFAULT_AI)
  })
})
