import { DEFAULT_AI, type AiSettings } from '../core/ai/chat'
import { newId, type BalanceInfo, type CardRow, type NovelDb, type SettingsRow } from './schema'
import { getSettings } from './settings'

/** 银行卡（计划 9）：每张卡一套 AI 接口，同一时间只用一张 */

type Cards = Pick<SettingsRow, 'cards' | 'activeCardId'>

/** 正在用的卡；没有就是 undefined */
export function activeCard(s: Cards): CardRow | undefined {
  return s.cards.find((c) => c.id === s.activeCardId)
}

/** 正在用的卡的地址、Key、模型；没有卡时是 DeepSeek 默认设置（Key 空着） */
export function activeAi(s: Cards): AiSettings {
  const c = activeCard(s)
  return c ? { baseUrl: c.baseUrl, apiKey: c.apiKey, model: c.model } : { ...DEFAULT_AI }
}

/** 列表顺序：正在用的第一张，其余按添加时间，先加的在前 */
export function orderCards(cards: readonly CardRow[], activeId: string | null): CardRow[] {
  return [...cards].sort((a, b) => Number(b.id === activeId) - Number(a.id === activeId) || a.addedAt - b.addedAt)
}

/** 在一个事务里读设置、改银行卡、存回去 */
async function change(db: NovelDb, fn: (s: SettingsRow) => Cards): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const s = await getSettings(db)
    await db.settings.put({ ...s, ...fn(s) })
  })
}

/** 加一张卡，返回它的 id。还没有正在用的卡时，新卡就是正在用的；已经有了就不换 */
export async function addCard(db: NovelDb, ai: AiSettings, now: number): Promise<string> {
  const id = newId()
  await change(db, (s) => ({
    cards: [...s.cards, { id, baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model, addedAt: now }],
    activeCardId: activeCard(s) ? s.activeCardId : id,
  }))
  return id
}

/** 改一张卡的地址、Key、模型。地址或 Key 变了，存着的余额就不是这张卡的了，去掉 */
export async function updateCard(db: NovelDb, id: string, ai: AiSettings): Promise<void> {
  await change(db, (s) => ({
    cards: s.cards.map((c) => {
      if (c.id !== id) return c
      const next: CardRow = { ...c, baseUrl: ai.baseUrl, apiKey: ai.apiKey, model: ai.model }
      if (c.baseUrl !== ai.baseUrl || c.apiKey !== ai.apiKey) delete next.balance
      return next
    }),
    activeCardId: s.activeCardId,
  }))
}

/** 优先使用：这张卡变成正在用的（没有这张卡就不变） */
export async function useCard(db: NovelDb, id: string): Promise<void> {
  await change(db, (s) => ({ cards: s.cards, activeCardId: s.cards.some((c) => c.id === id) ? id : s.activeCardId }))
}

/** 解除绑定：删掉这张卡。删的是正在用的，剩下排第一张的顶上；一张都不剩就是 null */
export async function removeCard(db: NovelDb, id: string): Promise<void> {
  await change(db, (s) => {
    const cards = s.cards.filter((c) => c.id !== id)
    const activeCardId = s.activeCardId === id ? (orderCards(cards, null)[0]?.id ?? null) : s.activeCardId
    return { cards, activeCardId }
  })
}

/** 存一张卡查到的余额 */
export async function saveCardBalance(db: NovelDb, id: string, balance: BalanceInfo): Promise<void> {
  await change(db, (s) => ({
    cards: s.cards.map((c) => (c.id === id ? { ...c, balance: { ...balance } } : c)),
    activeCardId: s.activeCardId,
  }))
}
