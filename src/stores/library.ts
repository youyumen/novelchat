import { defineStore } from 'pinia'
import { getCurrentScope, onScopeDispose, shallowRef } from 'vue'
import { pickGroupName } from '../core/import/prepare'
import type { NovelDb } from '../db/schema'
import { db as appDb, reader as appReader } from '../engine/app'
import { deleteBook, importBook, type ImportOptions, type PickedFile } from '../engine/books'
import { bookSummaries, type BookSummary } from '../engine/library'
import type { Reader } from '../engine/reader'
import { prepareInWorker } from '../platform/prepareWorker'

export interface LibraryDeps {
  db: NovelDb
  reader: Pick<Reader, 'open' | 'close' | 'onChange' | 'bookId'>
  /** 解码、切章节（App 里用 Worker 版本） */
  prepare?: ImportOptions['prepare']
  random?: () => number
  /** ms 毫秒以后调 fn（测试里换成假的） */
  later?: (ms: number, fn: () => void) => void
}

/** 正在读的书变化时，最多隔这么久重新取一次聊天列表 */
export const REFRESH_THROTTLE_MS = 1000

/**
 * 所有书（聊天列表用）和导入。
 * 什么时候重新取：正在读的书变化时（最多一秒一次）、导入以后、页面要的时候（打开聊天列表、回到前台）。
 */
export function makeLibrary(deps: LibraryDeps) {
  const books = shallowRef<BookSummary[]>([])
  /** 选好了文件、还在改群名的那一次导入 */
  const pending = shallowRef<{ file: PickedFile; name: string } | null>(null)
  const later = deps.later ?? ((ms: number, fn: () => void) => void setTimeout(fn, ms))

  let latest = 0
  async function refresh(): Promise<void> {
    const mine = ++latest
    const list = await bookSummaries(deps.db)
    if (mine === latest) books.value = list // 几次一起取时只要最后一次的结果
  }

  let scheduled = false
  const stop = deps.reader.onChange(() => {
    if (scheduled) return
    scheduled = true
    later(REFRESH_THROTTLE_MS, () => {
      scheduled = false
      void refresh()
    })
  })
  if (getCurrentScope()) onScopeDispose(stop)

  /** 选好了文件：随机起一个群名，等改群名页点"完成" */
  function startImport(file: PickedFile): void {
    pending.value = { file, name: pickGroupName(deps.random) }
  }

  function cancelImport(): void {
    pending.value = null
  }

  /** 改群名页点"完成"：建群、进群，返回书的 id。不能导入时抛 ImportError */
  async function finishImport(name: string): Promise<string> {
    const job = pending.value
    if (!job) throw new Error('没有要导入的文件')
    const id = await importBook(deps.db, job.file, name.trim(), { prepare: deps.prepare })
    pending.value = null
    await deps.reader.open(id)
    await refresh()
    return id
  }

  /** 退出群聊：删掉这本书的所有数据；正开着就先关上（不再发、不再预处理）。还在跑的 AI 回来时章节没了，什么都不存 */
  async function remove(bookId: string): Promise<void> {
    if (deps.reader.bookId === bookId) await deps.reader.close()
    await deleteBook(deps.db, bookId)
    await refresh()
  }

  return { books, pending, refresh, startImport, cancelImport, finishImport, remove }
}

export const useLibraryStore = defineStore('library', () => makeLibrary({ db: appDb, reader: appReader, prepare: prepareInWorker }))
