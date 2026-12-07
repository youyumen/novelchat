import { defineStore } from 'pinia'
import { getCurrentScope, onScopeDispose, shallowRef } from 'vue'
import { DEFAULT_AI, testConnection, type AiError, type AiSettings, type ChatResult } from '../core/ai/chat'
import { activeAi, addCard, orderCards, removeCard, updateCard, useCard } from '../db/cards'
import type { CardRow, NovelDb } from '../db/schema'
import { getSettings } from '../db/settings'
import { db as appDb, processor as appProcessor } from '../engine/app'
import type { Processor } from '../engine/processor'
import { transport } from '../platform/http'

export interface SettingsDeps {
  db: NovelDb
  processor: Pick<Processor, 'resume' | 'onChange' | 'error'>
  /** 测试连接 */
  test: (ai: AiSettings) => Promise<ChatResult>
  /** 加卡的时间；测试里换成假的 */
  now?: () => number
}

/** 去掉首尾空白；地址、模型空着就用默认的（DeepSeek） */
export const cleanAi = (ai: AiSettings): AiSettings => ({
  baseUrl: ai.baseUrl.trim() || DEFAULT_AI.baseUrl,
  apiKey: ai.apiKey.trim(),
  model: ai.model.trim() || DEFAULT_AI.model,
})

/**
 * AI 接口设置：银行卡（计划 9，每张卡一套地址、Key、模型，同一时间只用一张）和连不上 AI 的原因。
 * 正在用的设置变了（改了正在用的卡、优先使用、解除绑定）就让预处理接着来（设计文档 6.5：改了设置就重试）。
 */
export function makeSettings(deps: SettingsDeps) {
  const now = deps.now ?? Date.now
  /** 排好序：正在用的第一张，其余按添加时间 */
  const cards = shallowRef<CardRow[]>([])
  const activeId = shallowRef<string | null>(null)
  /** 正在用的卡的设置；没有卡是默认的 DeepSeek（Key 空着） */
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
    cards.value = orderCards(s.cards, s.activeCardId)
    activeId.value = s.activeCardId
    ai.value = activeAi(s)
    usageTokens.value = s.usageTokens
  }

  /** 改完重新读一遍；正在用的设置变了就接着处理 */
  async function reload(): Promise<void> {
    const before = JSON.stringify(ai.value)
    await load()
    if (JSON.stringify(ai.value) !== before) deps.processor.resume()
  }

  /** 加一张卡（还没有正在用的卡时它就是正在用的），返回 id */
  async function add(next: AiSettings): Promise<string> {
    const id = await addCard(deps.db, cleanAi(next), now())
    await reload()
    return id
  }

  async function update(id: string, next: AiSettings): Promise<void> {
    await updateCard(deps.db, id, cleanAi(next))
    await reload()
  }

  /** 优先使用 */
  async function use(id: string): Promise<void> {
    await useCard(deps.db, id)
    await reload()
  }

  /** 解除绑定 */
  async function remove(id: string): Promise<void> {
    await removeCard(deps.db, id)
    await reload()
  }

  /** 用这些设置发一个很小的请求，不用先保存 */
  async function test(next: AiSettings): Promise<{ ok: true } | { ok: false; error: AiError }> {
    const result = await deps.test(cleanAi(next))
    return result.ok ? { ok: true } : { ok: false, error: result.error }
  }

  return { cards, activeId, ai, usageTokens, error, load, add, update, use, remove, test }
}

export const useSettingsStore = defineStore('settings', () =>
  makeSettings({ db: appDb, processor: appProcessor, test: (ai) => testConnection(ai, transport) }),
)
