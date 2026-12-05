import { defineStore } from 'pinia'
import { getCurrentScope, onScopeDispose, shallowRef } from 'vue'
import { DEFAULT_AI, testConnection, type AiError, type AiSettings, type ChatResult } from '../core/ai/chat'
import type { NovelDb } from '../db/schema'
import { getSettings, saveAiSettings } from '../db/settings'
import { db as appDb, processor as appProcessor } from '../engine/app'
import type { Processor } from '../engine/processor'
import { transport } from '../platform/http'

export interface SettingsDeps {
  db: NovelDb
  processor: Pick<Processor, 'resume' | 'onChange' | 'error'>
  /** 测试连接 */
  test: (ai: AiSettings) => Promise<ChatResult>
}

/** 去掉首尾空白；地址、模型空着就用默认的（DeepSeek） */
export const cleanAi = (ai: AiSettings): AiSettings => ({
  baseUrl: ai.baseUrl.trim() || DEFAULT_AI.baseUrl,
  apiKey: ai.apiKey.trim(),
  model: ai.model.trim() || DEFAULT_AI.model,
})

/** AI 接口设置（Key 在 钱包 → 银行卡，地址和模型在 设置 → 通用 → 更多）和连不上 AI 的原因 */
export function makeSettings(deps: SettingsDeps) {
  const ai = shallowRef<AiSettings>({ ...DEFAULT_AI })
  const usageTokens = shallowRef(0)
  /** 预处理停下的原因；null = 没问题 */
  const error = shallowRef<AiError | null>(deps.processor.error)
  const stop = deps.processor.onChange(() => {
    error.value = deps.processor.error
  })
  if (getCurrentScope()) onScopeDispose(stop)

  async function load(): Promise<void> {
    const s = await getSettings(deps.db)
    ai.value = { ...s.ai }
    usageTokens.value = s.usageTokens
  }

  /** 存好以后接着处理（设计文档 6.5：改了设置就重试） */
  async function save(next: AiSettings): Promise<void> {
    const clean = cleanAi(next)
    await saveAiSettings(deps.db, clean)
    ai.value = clean
    deps.processor.resume()
  }

  /** 用这些设置发一个很小的请求，不用先保存 */
  async function test(next: AiSettings): Promise<{ ok: true } | { ok: false; error: AiError }> {
    const result = await deps.test(cleanAi(next))
    return result.ok ? { ok: true } : { ok: false, error: result.error }
  }

  return { ai, usageTokens, error, load, save, test }
}

export const useSettingsStore = defineStore('settings', () =>
  makeSettings({ db: appDb, processor: appProcessor, test: (ai) => testConnection(ai, transport) }),
)
