import { ImportError } from '../core/import/decode'
import { bookTitleOf, prepareImport, tooLargeMessage, type PreparedBook } from '../core/import/prepare'
import { newId, type BookRow, type ChapterRow, type CharacterRow, type ImageRow, type NovelDb } from '../db/schema'

/** 文件选择器给的文件（浏览器的 File 就符合） */
export interface PickedFile {
  name: string
  size: number
  arrayBuffer(): Promise<ArrayBuffer>
}

/** 旁白的默认名字 */
export const NARRATOR_NAME = '小助手'

export interface ImportOptions {
  /** 解码和切章节；界面上换成在 Web Worker 里跑的版本（计划 4） */
  prepare?: (bytes: Uint8Array) => PreparedBook | Promise<PreparedBook>
  now?: () => number
  random?: () => number
}

/** 导入一本书（设计文档 6.1；epub 和插图见计划 12），返回书的 id。不能导入时抛 ImportError */
export async function importBook(db: NovelDb, file: PickedFile, groupName: string, options: ImportOptions = {}): Promise<string> {
  const tooLarge = tooLargeMessage(file.name, file.size)
  if (tooLarge !== null) throw new ImportError('tooLarge', tooLarge)
  const prepare = options.prepare ?? prepareImport
  const now = (options.now ?? Date.now)()
  const random = options.random ?? Math.random
  const prepared = await prepare(new Uint8Array(await file.arrayBuffer()))
  if (prepared.chapters.length === 0) throw new ImportError('empty', '文件是空的，不能导入')

  const bookId = newId()
  const images: ImageRow[] = prepared.images.map((i) => ({
    bookId,
    no: i.no,
    data: new Blob([i.data as Uint8Array<ArrayBuffer>], { type: i.type }),
    type: i.type,
    width: i.width,
    height: i.height,
  }))
  const chapters: ChapterRow[] = prepared.chapters.map((c) => ({
    id: newId(),
    bookId,
    index: c.index,
    title: c.title,
    rawText: c.text,
    isPreface: c.isPreface,
    batchCount: c.batchCount,
    doneBatches: [],
    status: c.batchCount === 0 ? 'done' : 'pending',
    sentCount: 0,
    rawFallback: false,
  }))
  const book: BookRow = {
    id: bookId,
    title: bookTitleOf(file.name),
    fileName: file.name,
    fileSize: file.size,
    groupName,
    readPosition: null,
    activeChapterId: (chapters.find((c) => !c.isPreface) ?? chapters[0]!).id,
    lastReadAt: now,
    importedAt: now,
    fakeTimeSeed: Math.floor(random() * 2 ** 31),
  }
  const narrator: CharacterRow = { id: newId(), bookId, name: NARRATOR_NAME, aliases: [], colorIndex: 0, isNarrator: true, seen: true }

  try {
    await db.transaction('rw', [db.books, db.chapters, db.characters, db.images], async () => {
      await db.books.add(book)
      await db.chapters.bulkAdd(chapters)
      await db.characters.add(narrator)
      if (images.length > 0) await db.images.bulkAdd(images)
    })
  } catch (e) {
    if (isQuotaError(e)) throw new ImportError('noSpace', '手机存储空间不够，不能导入')
    throw e
  }
  return bookId
}

/** 解散群聊：删掉这本书和它的章节、人物、消息、插图、换过的头像 */
export async function deleteBook(db: NovelDb, bookId: string): Promise<void> {
  await db.transaction('rw', [db.books, db.chapters, db.characters, db.messages, db.images, db.avatars], async () => {
    await db.avatars.where('bookId').equals(bookId).delete()
    await db.images.where('bookId').equals(bookId).delete()
    await db.messages.where('bookId').equals(bookId).delete()
    await db.characters.where('bookId').equals(bookId).delete()
    await db.chapters.where('bookId').equals(bookId).delete()
    await db.books.delete(bookId)
  })
}

/** Dexie 有时把空间不够包在另一个错误里（inner）；恢复备份也用（计划 10） */
export function isQuotaError(e: unknown): boolean {
  const err = e as { name?: unknown; inner?: { name?: unknown } } | null
  return err?.name === 'QuotaExceededError' || err?.inner?.name === 'QuotaExceededError'
}
