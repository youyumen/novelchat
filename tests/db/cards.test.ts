import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { DEFAULT_AI } from '../../src/core/ai/chat'
import { activeAi, activeCard, addCard, orderCards, removeCard, saveCardBalance, updateCard, useCard } from '../../src/db/cards'
import { NovelDb, toCards, type CardRow } from '../../src/db/schema'
import { getSettings } from '../../src/db/settings'
import { freshDb } from './fresh'

const KIMI = { baseUrl: 'https://api.moonshot.cn/v1', apiKey: 'sk-kimi', model: 'kimi-k2' }
const DS = { ...DEFAULT_AI, apiKey: 'sk-ds' }
const BAL = { amount: '49.74', currency: 'CNY', at: 1 }

/** 开一个第 3 版的库，存一行旧设置，关掉 */
async function v3With(settings: Record<string, unknown>): Promise<string> {
  const name = `test-${crypto.randomUUID()}`
  const v3 = new Dexie(name)
  v3.version(1).stores({
    books: 'id, lastReadAt',
    chapters: 'id, bookId, [bookId+index]',
    characters: 'id, bookId',
    messages: '++id, bookId, [chapterId+seq+sub]',
    settings: 'id',
  })
  v3.version(2).stores({ usage: '++id, at' })
  v3.version(3).stores({ friends: 'id, addedAt', dms: '++id, [chatId+at]' })
  await v3.table('books').put({ id: 'b1', title: '书' })
  await v3.table('settings').put({ id: 'app', sendSpeed: 'fast', usageTokens: 99, introAt: 5, ...settings })
  v3.close()
  return name
}

describe('数据库第 4 版：银行卡（计划 9）', () => {
  it('从第 3 版升级：旧的 Key 变成第一张卡，余额跟过去，也是正在用的；别的设置不变', async () => {
    const db = new NovelDb(await v3With({ ai: DS, balance: BAL }))
    const s = await getSettings(db)
    expect(s).toMatchObject({ sendSpeed: 'fast', usageTokens: 99, introAt: 5 })
    expect(s).not.toHaveProperty('ai')
    expect(s).not.toHaveProperty('balance')
    expect(s.cards).toHaveLength(1)
    expect(s.cards[0]).toMatchObject({ ...DS, balance: BAL })
    expect(s.activeCardId).toBe(s.cards[0]!.id)
    expect(await db.books.get('b1')).toMatchObject({ title: '书' })
  })

  it('从第 3 版升级：Key 是空的就没有卡', async () => {
    const db = new NovelDb(await v3With({ ai: { ...DEFAULT_AI, model: '改过的模型' } }))
    expect(await getSettings(db)).toMatchObject({ cards: [], activeCardId: null, sendSpeed: 'fast' })
  })

  it('toCards：只有空白的 Key 也算没填；没有余额就不带', () => {
    expect(toCards({ ai: { ...DEFAULT_AI, apiKey: '  ' } }, 'x', 1)).toEqual({ cards: [], activeCardId: null })
    expect(toCards({}, 'x', 1)).toEqual({ cards: [], activeCardId: null })
    expect(toCards({ ai: KIMI }, 'x', 7)).toEqual({ cards: [{ id: 'x', ...KIMI, addedAt: 7 }], activeCardId: 'x' })
  })

  it('新装的：没有卡；正在用的设置是 DeepSeek 默认的，Key 空着', async () => {
    const s = await getSettings(freshDb())
    expect(s).toEqual({ id: 'app', cards: [], activeCardId: null, sendSpeed: 'normal', usageTokens: 0 })
    expect(activeCard(s)).toBeUndefined()
    expect(activeAi(s)).toEqual(DEFAULT_AI)
  })

  it('加卡：第一张自动正在用；第二张不顶替', async () => {
    const db = freshDb()
    const a = await addCard(db, DS, 100)
    const b = await addCard(db, KIMI, 200)
    const s = await getSettings(db)
    expect(s.cards.map((c) => [c.id, c.apiKey, c.addedAt])).toEqual([
      [a, 'sk-ds', 100],
      [b, 'sk-kimi', 200],
    ])
    expect(s.activeCardId).toBe(a)
    expect(activeAi(s)).toEqual(DS)
  })

  it('优先使用：换成这张；不存在的 id 不变', async () => {
    const db = freshDb()
    const a = await addCard(db, DS, 100)
    const b = await addCard(db, KIMI, 200)
    await useCard(db, b)
    expect(activeAi(await getSettings(db))).toEqual(KIMI)
    await useCard(db, 'nope')
    expect((await getSettings(db)).activeCardId).toBe(b)
    expect(a).not.toBe(b)
  })

  it('改卡：只改这一张；地址或 Key 变了余额去掉，只改模型余额留着', async () => {
    const db = freshDb()
    const a = await addCard(db, DS, 100)
    const b = await addCard(db, KIMI, 200)
    await saveCardBalance(db, a, BAL)
    await updateCard(db, a, { ...DS, model: 'deepseek-pro' })
    let s = await getSettings(db)
    expect(s.cards[0]).toMatchObject({ model: 'deepseek-pro', balance: BAL })
    expect(s.cards[1]).toMatchObject(KIMI)
    await updateCard(db, a, { ...DS, apiKey: 'sk-new' })
    s = await getSettings(db)
    expect(s.cards[0]!.apiKey).toBe('sk-new')
    expect(s.cards[0]).not.toHaveProperty('balance')
    expect(s.activeCardId).toBe(a)
    expect(b).toBeTruthy()
  })

  it('解除绑定：删没在用的，正在用的不变', async () => {
    const db = freshDb()
    const a = await addCard(db, DS, 100)
    const b = await addCard(db, KIMI, 200)
    await removeCard(db, b)
    expect(await getSettings(db)).toMatchObject({ activeCardId: a })
    expect((await getSettings(db)).cards.map((c) => c.id)).toEqual([a])
  })

  it('解除绑定：删正在用的，剩下最早加的顶上；删到一张不剩是 null', async () => {
    const db = freshDb()
    const a = await addCard(db, DS, 100)
    const c = await addCard(db, KIMI, 300)
    const b = await addCard(db, { ...KIMI, apiKey: 'sk-2' }, 200)
    await useCard(db, c)
    await removeCard(db, c)
    expect((await getSettings(db)).activeCardId).toBe(a)
    await removeCard(db, a)
    expect((await getSettings(db)).activeCardId).toBe(b)
    await removeCard(db, b)
    expect(await getSettings(db)).toMatchObject({ cards: [], activeCardId: null })
    expect(activeAi(await getSettings(db))).toEqual(DEFAULT_AI)
  })

  it('存余额：只存到这张卡上', async () => {
    const db = freshDb()
    const a = await addCard(db, DS, 100)
    const b = await addCard(db, KIMI, 200)
    await saveCardBalance(db, a, BAL)
    const s = await getSettings(db)
    expect(s.cards.find((c) => c.id === a)!.balance).toEqual(BAL)
    expect(s.cards.find((c) => c.id === b)).not.toHaveProperty('balance')
  })

  it('列表顺序：正在用的第一，其余按添加时间', () => {
    const card = (id: string, addedAt: number): CardRow => ({ id, ...KIMI, addedAt })
    const cards = [card('c', 300), card('a', 100), card('b', 200)]
    expect(orderCards(cards, 'b').map((c) => c.id)).toEqual(['b', 'a', 'c'])
    expect(orderCards(cards, null).map((c) => c.id)).toEqual(['a', 'b', 'c'])
    expect(cards.map((c) => c.id)).toEqual(['c', 'a', 'b'])
  })
})
