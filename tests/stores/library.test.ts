import { describe, expect, it } from 'vitest'
import { effectScope } from 'vue'
import { GROUP_NAMES } from '../../src/core/import/prepare'
import { ImportError } from '../../src/core/import/decode'
import { importBook } from '../../src/engine/books'
import { makeLibrary } from '../../src/stores/library'
import { fileOf, freshDb } from '../engine/helpers'
import { Reader } from '../../src/engine/reader'
import { FakeClock, FakeQueue, IMPORTED_AT, THREE } from '../engine/readerHelpers'

class FakeReader {
  opened: string[] = []
  private readonly listeners = new Set<() => void>()
  bookId: string | null = null
  async close() {}
  async open(id: string) {
    this.opened.push(id)
  }
  onChange(listener: () => void) {
    this.listeners.add(listener)
    return () => void this.listeners.delete(listener)
  }
  change() {
    for (const l of this.listeners) l()
  }
}

function setup() {
  const db = freshDb()
  const reader = new FakeReader()
  const timers: { ms: number; fn: () => void }[] = []
  const scope = effectScope()
  const store = scope.run(() => makeLibrary({ db, reader, random: () => 0, later: (ms, fn) => void timers.push({ ms, fn }) }))!
  return { db, reader, timers, scope, store }
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 20))

describe('library store', () => {
  it('refresh 取出所有书，最近读的在前面', async () => {
    const { db, store } = setup()
    await importBook(db, fileOf('a.txt', THREE), 'A群', { now: () => 1 })
    await importBook(db, fileOf('b.txt', THREE), 'B群', { now: () => 2 })
    await store.refresh()
    expect(store.books.value.map((b) => b.groupName)).toEqual(['B群', 'A群'])
  })

  it('导入：选好文件起一个随机群名；点"完成"建群、进群、刷新列表', async () => {
    const { reader, store } = setup()
    store.startImport(fileOf('书.txt', THREE))
    expect(store.pending.value?.name).toBe(GROUP_NAMES[0])
    const id = await store.finishImport('  读书群 ')
    expect(store.pending.value).toBeNull()
    expect(reader.opened).toEqual([id])
    expect(store.books.value.map((b) => [b.id, b.groupName])).toEqual([[id, '读书群']])
  })

  it('不能导入时抛 ImportError，什么都不建；取消就清掉', async () => {
    const { reader, store } = setup()
    store.startImport(fileOf('空.txt', '  \n '))
    await expect(store.finishImport('群')).rejects.toBeInstanceOf(ImportError)
    expect(reader.opened).toEqual([])
    store.cancelImport()
    expect(store.pending.value).toBeNull()
    await expect(store.finishImport('群')).rejects.toThrow('没有要导入的文件')
  })

  it('正在读的书变了：一秒以后重新取一次，中间再变也只取一次', async () => {
    const { db, reader, timers, store } = setup()
    reader.change()
    reader.change()
    expect(timers.map((t) => t.ms)).toEqual([1000])
    await importBook(db, fileOf('a.txt', THREE), 'A群')
    timers[0]!.fn()
    await flush()
    expect(store.books.value.map((b) => b.groupName)).toEqual(['A群'])
    reader.change()
    expect(timers).toHaveLength(2)
  })
})

describe('library store：退出群聊', () => {
  it('删掉这本书的所有数据；正开着就先关上；列表里没有了', async () => {
    const db = freshDb()
    const queue = new FakeQueue()
    const reader = new Reader({ db, queue, clock: new FakeClock(IMPORTED_AT) })
    const scope = effectScope()
    const store = scope.run(() => makeLibrary({ db, reader, later: () => {} }))!
    const keep = await importBook(db, fileOf('a.txt', THREE), 'A群', { now: () => 1 })
    const gone = await importBook(db, fileOf('b.txt', THREE), 'B群', { now: () => 2 })
    await reader.open(gone)
    await store.refresh()
    expect(store.books.value.map((b) => b.id)).toEqual([gone, keep])

    await store.remove(gone)
    expect(reader.bookId).toBeNull()
    expect(await db.books.get(gone)).toBeUndefined()
    expect(await db.chapters.where('bookId').equals(gone).count()).toBe(0)
    expect(await db.characters.where('bookId').equals(gone).count()).toBe(0)
    expect(await db.messages.where('bookId').equals(gone).count()).toBe(0)
    expect(store.books.value.map((b) => b.id)).toEqual([keep])

    await store.remove(keep) // 没开着的书：不去关 reader
    expect(store.books.value).toEqual([])
    scope.stop()
  })
})
