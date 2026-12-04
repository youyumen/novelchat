import { DEFAULT_AI, type AiSettings } from '../core/ai/chat'
import type { NovelDb, SendSpeed, SettingsRow } from './schema'

export const DEFAULT_SETTINGS: SettingsRow = { id: 'app', ai: DEFAULT_AI, sendSpeed: 'normal', usageTokens: 0 }

/** 读设置；没存过就给一份默认值的副本 */
export async function getSettings(db: NovelDb): Promise<SettingsRow> {
  return (await db.settings.get('app')) ?? structuredClone(DEFAULT_SETTINGS)
}

export async function saveAiSettings(db: NovelDb, ai: AiSettings): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings(db)), ai: { ...ai } })
  })
}

/** 存消息速度（发"快点""慢点"时） */
export async function saveSendSpeed(db: NovelDb, sendSpeed: SendSpeed): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings(db)), sendSpeed })
  })
}

/** 累计用量（需求 AI-01 设置页显示） */
export async function addUsage(db: NovelDb, tokens: number): Promise<void> {
  if (tokens <= 0) return
  await db.transaction('rw', db.settings, async () => {
    const s = await getSettings(db)
    await db.settings.put({ ...s, usageTokens: s.usageTokens + tokens })
  })
}
