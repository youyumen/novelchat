import Dexie from 'dexie'
import type { ChapterRow, MessageRow, NovelDb } from './schema'

/** 一本书的全部章节，按顺序 */
export function chaptersOf(db: NovelDb, bookId: string): Promise<ChapterRow[]> {
  return db.chapters.where('[bookId+index]').between([bookId, Dexie.minKey], [bookId, Dexie.maxKey]).toArray()
}

/** 一本书第 from 到第 to 章（两头都算），按顺序 */
export function chapterRange(db: NovelDb, bookId: string, from: number, to: number): Promise<ChapterRow[]> {
  return db.chapters.where('[bookId+index]').between([bookId, from], [bookId, to], true, true).toArray()
}

/** 一章的全部消息，按 seq、sub 排好 */
export function messagesOf(db: NovelDb, chapterId: string): Promise<MessageRow[]> {
  return db.messages
    .where('[chapterId+seq+sub]')
    .between([chapterId, -Infinity, -Infinity], [chapterId, Infinity, Infinity])
    .toArray()
}
