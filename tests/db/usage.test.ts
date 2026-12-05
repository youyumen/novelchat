import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'
import { listUsage } from '../../src/db/queries'
import { NovelDb, type UsageRow } from '../../src/db/schema'
import { getSettings, recordUsage, saveAiSettings, saveBalance } from '../../src/db/settings'
import { DEFAULT_AI } from '../../src/core/ai/chat'
import { freshDb } from './fresh'

const row = (at: number, total: number, groupName = '项目对接群'): Omit<UsageRow, 'id'> => ({
  at,
  bookId: 'b1',
  chapterId: 'c1',
  groupName,
  model: 'deepseek-flash',
  hit: 1,
  miss: total - 2,
  output: 1,
  total,
})

describe('数据库第 2 版：用量表（计划 7）', () => {
  it('从第 1 版升级：旧数据都在，多了一张空的用量表', async () => {
    const name = `test-${crypto.randomUUID()}`
    const v1 = new Dexie(name)
    v1.version(1).stores({
      books: 'id, lastReadAt',
      chapters: 'id, bookId, [bookId+index]',
      characters: 'id, bookId',
      messages: '++id, bookId, [chapterId+seq+sub]',
      settings: 'id',
    })
    await v1.table('books').put({ id: 'b1', title: '书' })
    await v1.table('settings').put({ id: 'app', ai: DEFAULT_AI, sendSpeed: 'fast', usageTokens: 99 })
    v1.close()

    const db = new NovelDb(name)
    expect(await db.books.get('b1')).toMatchObject({ title: '书' })
    expect(await getSettings(db)).toMatchObject({ sendSpeed: 'fast', usageTokens: 99 })
    expect(await db.usage.count()).toBe(0)
  })

  it('记账：加一行，同时累加总用量；0 不记', async () => {
    const db = freshDb()
    await recordUsage(db, row(1000, 30))
    await recordUsage(db, row(2000, 12, '午饭搭子'))
    await recordUsage(db, row(3000, 0))
    expect((await getSettings(db)).usageTokens).toBe(42)
    expect((await listUsage(db)).map((r) => [r.groupName, r.total])).toEqual([
      ['午饭搭子', 12],
      ['项目对接群', 30],
    ])
  })

  it('同一毫秒记的两行，后记的排前面', async () => {
    const db = freshDb()
    await recordUsage(db, row(5000, 10))
    await recordUsage(db, row(5000, 20))
    expect((await listUsage(db)).map((r) => r.total)).toEqual([20, 10])
  })

  it('存余额，别的设置不变', async () => {
    const db = freshDb()
    await saveAiSettings(db, { ...DEFAULT_AI, apiKey: 'k' })
    await saveBalance(db, { amount: '49.74', currency: 'CNY', at: 123 })
    const s = await getSettings(db)
    expect(s.balance).toEqual({ amount: '49.74', currency: 'CNY', at: 123 })
    expect(s.ai.apiKey).toBe('k')
  })
})
