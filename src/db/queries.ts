import Dexie from 'dexie'
import type { ChapterRow, MessageRow, NovelDb, UsageRow } from './schema'

/** 一本书的全部章节，按顺序 */
export function chaptersOf(db: NovelDb, bookId: string): Promise<ChapterRow[]> {
  return db.chapters.where('[bookId+index]').between([bookId, Dexie.minKey], [bookId, Dexie.maxKey]).toArray()
}

/** 一本书第 from 到第 to 章（两头都算），按顺序 */
export function chapterRange(db: NovelDb, bookId: string, from: number, to: number): Promise<ChapterRow[]> {
  return db.chapters.where('[bookId+index]').between([bookId, from], [bookId, to], true, true).toArray()
}

/** 最近打开的那本书；一本都没有返回 undefined */
export async function latestBookId(db: NovelDb): Promise<string | undefined> {
  return (await db.books.orderBy('lastReadAt').last())?.id
}

/** 一章的全部消息，按 seq、sub 排好 */
export function messagesOf(db: NovelDb, chapterId: string): Promise<MessageRow[]> {
  return db.messages
    .where('[chapterId+seq+sub]')
    .between([chapterId, -Infinity, -Infinity], [chapterId, Infinity, Infinity])
    .toArray()
}

/** 账单（计划 7）：所有用量，新的在前；同一毫秒的按记的先后，后记的在前 */
export async function listUsage(db: NovelDb): Promise<UsageRow[]> {
  const rows = await db.usage.toArray()
  return rows.sort((a, b) => b.at - a.at || b.id - a.id)
}
