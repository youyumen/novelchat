import { DEFAULT_SPEED, normalizeSpeed } from '../core/read/speed'
import type { NovelDb, SendSpeed, SettingsRow, UsageRow } from './schema'

/** 没存过的设置：没有银行卡（银行卡的读写在 db/cards.ts） */
export const DEFAULT_SETTINGS: SettingsRow = { id: 'app', cards: [], activeCardId: null, sendSpeed: DEFAULT_SPEED, usageTokens: 0 }

/** 读设置；没存过就给一份默认值的副本。以前存的速度文字换成档位 */
export async function getSettings(db: NovelDb): Promise<SettingsRow> {
  const saved = await db.settings.get('app')
  return saved ? { ...saved, sendSpeed: normalizeSpeed(saved.sendSpeed) } : structuredClone(DEFAULT_SETTINGS)
}

/** 存消息速度（发"@所有人 快点""@所有人 慢点"时） */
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

/** 记一次 AI 请求的用量（计划 7）：账单加一行，同时累加总用量；0 不记 */
export async function recordUsage(db: NovelDb, row: Omit<UsageRow, 'id'>): Promise<void> {
  if (row.total <= 0) return
  await db.transaction('rw', db.settings, db.usage, async () => {
    const s = await getSettings(db)
    await db.settings.put({ ...s, usageTokens: s.usageTokens + row.total })
    await db.usage.add(row as UsageRow)
  })
}

/** 微信团队说明的时间（计划 8）：存过就用存着的，没有就存 now。返回存着的时间 */
export async function ensureIntroAt(db: NovelDb, now: number): Promise<number> {
  return db.transaction('rw', db.settings, async () => {
    const s = await getSettings(db)
    if (s.introAt !== undefined) return s.introAt
    await db.settings.put({ ...s, introAt: now })
    return now
  })
}
