import { ImportError, MAX_FILE_BYTES } from '../core/import/decode'
import { prepareImport, type PreparedChapter } from '../core/import/prepare'
import { newId, type BookRow, type ChapterRow, type CharacterRow, type NovelDb } from '../db/schema'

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
  prepare?: (bytes: Uint8Array) => PreparedChapter[] | Promise<PreparedChapter[]>
  now?: () => number
  random?: () => number
}

/** 导入一本书（设计文档 6.1），返回书的 id。不能导入时抛 ImportError */
export async function importBook(db: NovelDb, file: PickedFile, groupName: string, options: ImportOptions = {}): Promise<string> {
  if (file.size > MAX_FILE_BYTES) throw new ImportError('tooLarge', '文件超过 20MB，不能导入')
  const prepare = options.prepare ?? prepareImport
  const now = (options.now ?? Date.now)()
  const random = options.random ?? Math.random
  const prepared = await prepare(new Uint8Array(await file.arrayBuffer()))
  if (prepared.length === 0) throw new ImportError('empty', '文件是空的，不能导入')

  const bookId = newId()
  const chapters: ChapterRow[] = prepared.map((c) => ({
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
    title: file.name.replace(/\.txt$/i, ''),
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
    await db.transaction('rw', [db.books, db.chapters, db.characters], async () => {
      await db.books.add(book)
      await db.chapters.bulkAdd(chapters)
      await db.characters.add(narrator)
    })
  } catch (e) {
    if (isQuotaError(e)) throw new ImportError('noSpace', '手机存储空间不够，不能导入')
    throw e
  }
  return bookId
}

/** 解散群聊：删掉这本书和它的章节、人物、消息 */
export async function deleteBook(db: NovelDb, bookId: string): Promise<void> {
  await db.transaction('rw', [db.books, db.chapters, db.characters, db.messages], async () => {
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
