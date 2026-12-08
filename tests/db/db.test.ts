import { describe, expect, it } from 'vitest'
import { chaptersOf, latestBookId, messagesOf } from '../../src/db/queries'
import type { BookRow, ChapterRow } from '../../src/db/schema'
import { addUsage, getSettings, saveSendSpeed } from '../../src/db/settings'
import { freshDb } from './fresh'

describe('设置', () => {
  it('没存过时给默认值；改了拿到的值不影响默认值', async () => {
    const db = freshDb()
    const s = await getSettings(db)
    expect(s).toEqual({ id: 'app', cards: [], activeCardId: null, sendSpeed: 6, usageTokens: 0 })
    s.cards.push({ id: 'x', baseUrl: '', apiKey: '改了', model: '', addedAt: 0 })
    expect((await getSettings(db)).cards).toEqual([])
  })

  it('累计用量，0 不记', async () => {
    const db = freshDb()
    await addUsage(db, 10)
    await addUsage(db, 5)
    await addUsage(db, 0)
    expect((await getSettings(db)).usageTokens).toBe(15)
  })

  it('存消息速度，别的设置不变', async () => {
    const db = freshDb()
    await addUsage(db, 7)
    await saveSendSpeed(db, 10)
    const s = await getSettings(db)
    expect(s.sendSpeed).toBe(10)
    expect(s.usageTokens).toBe(7)
  })

  it('以前存的速度文字读出来是档位：慢、中、快、立刻换成 2、6、10、13', async () => {
    const db = freshDb()
    for (const [old, level] of [['slow', 2], ['normal', 6], ['fast', 10], ['instant', 13]] as const) {
      await db.settings.put({ id: 'app', cards: [], activeCardId: null, sendSpeed: old as unknown as number, usageTokens: 0 })
      expect((await getSettings(db)).sendSpeed).toBe(level)
    }
  })
})

describe('查询', () => {
  it('一本书的章节按顺序；一章的消息按 seq、sub 排，你的感言排在它前面那条后面', async () => {
    const db = freshDb()
    const chapter = (id: string, bookId: string, index: number): ChapterRow => ({
      id, bookId, index, title: id, rawText: '', isPreface: false, batchCount: 1, doneBatches: [], status: 'pending', sentCount: 0, rawFallback: false,
    })
    await db.chapters.bulkAdd([chapter('c2', 'b', 1), chapter('x', 'other', 0), chapter('c1', 'b', 0)])
    expect((await chaptersOf(db, 'b')).map((c) => c.id)).toEqual(['c1', 'c2'])

    const base = { bookId: 'b', unitIds: [], speakerId: null }
    await db.messages.bulkAdd([
      { ...base, chapterId: 'c1', seq: 10000, sub: 0, kind: 'narration', text: '第二批' },
      { ...base, chapterId: 'c1', seq: 0, sub: 1, kind: 'mine', text: '你的感言' },
      { ...base, chapterId: 'c2', seq: 0, sub: 0, kind: 'narration', text: '别的章' },
      { ...base, chapterId: 'c1', seq: 0, sub: 0, kind: 'narration', text: '第一批' },
    ])
    expect((await messagesOf(db, 'c1')).map((m) => m.text)).toEqual(['第一批', '你的感言', '第二批'])
  })
})

describe('latestBookId', () => {
  it('最近打开的那本书；一本都没有是 undefined', async () => {
    const db = freshDb()
    expect(await latestBookId(db)).toBeUndefined()
    const book = (id: string, lastReadAt: number): BookRow => ({
      id, title: id, fileName: `${id}.txt`, fileSize: 1, groupName: id, readPosition: null,
      activeChapterId: 'c', lastReadAt, importedAt: 0, fakeTimeSeed: 1,
    })
    await db.books.bulkAdd([book('a', 300), book('b', 500), book('c', 100)])
    expect(await latestBookId(db)).toBe('b')
  })
})
