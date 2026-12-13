import { describe, expect, it, vi } from 'vitest'
import { MAX_FILE_BYTES } from '../../src/core/import/decode'
import { MAX_EPUB_BYTES } from '../../src/core/import/epub'
import { chaptersOf } from '../../src/db/queries'
import { deleteBook, importBook } from '../../src/engine/books'
import { epubOf, fakeImage, fileOf, freshDb, imageLine, TWO_BATCH_TEXT } from './helpers'

describe('importBook', () => {
  it('存下书、章节和旁白；正在发的是第一个正文章节', async () => {
    const db = freshDb()
    const text = `书名\n第一章 开始\n林晚推开门。\n第二章 夜\n${TWO_BATCH_TEXT}`
    const bookId = await importBook(db, fileOf('我的小说.txt', text), '项目对接群', { now: () => 1000, random: () => 0.5 })
    const chapters = await chaptersOf(db, bookId)
    expect(chapters.map((c) => [c.index, c.title, c.isPreface, c.batchCount, c.status])).toEqual([
      [0, '开头', true, 1, 'pending'],
      [1, '第一章 开始', false, 1, 'pending'],
      [2, '第二章 夜', false, 2, 'pending'],
    ])
    expect(chapters[1]).toMatchObject({ bookId, rawText: '林晚推开门。', doneBatches: [], sentCount: 0, rawFallback: false })
    expect(await db.books.get(bookId)).toMatchObject({
      title: '我的小说',
      fileName: '我的小说.txt',
      groupName: '项目对接群',
      readPosition: null,
      activeChapterId: chapters[1]!.id,
      lastReadAt: 1000,
      importedAt: 1000,
      fakeTimeSeed: 2 ** 30,
    })
    expect(await db.characters.where('bookId').equals(bookId).toArray()).toEqual([
      { id: expect.any(String), bookId, name: '小助手', aliases: [], colorIndex: 0, isNarrator: true, seen: true },
    ])
  })

  it('超过 20MB 的文件不读内容，直接拒绝', async () => {
    const db = freshDb()
    const arrayBuffer = vi.fn(async () => new ArrayBuffer(0))
    await expect(importBook(db, { name: 'big.txt', size: MAX_FILE_BYTES + 1, arrayBuffer }, '群')).rejects.toMatchObject({ reason: 'tooLarge' })
    expect(arrayBuffer).not.toHaveBeenCalled()
    expect(await db.books.count()).toBe(0)
  })

  it('epub（计划 12）：书名去掉 .epub，插图存进插图表；epub 能到 100MB', async () => {
    const db = freshDb()
    const file = { ...fileOf('无职转生.EPUB', ''), size: MAX_FILE_BYTES + 1 }
    const bookId = await importBook(db, file, '群', { prepare: epubOf(`甲。\n${imageLine(0)}`, [fakeImage(0, 1000, 1480)]) })
    expect(await db.books.get(bookId)).toMatchObject({ title: '无职转生', fileName: '无职转生.EPUB' })
    const [image] = await db.images.where('bookId').equals(bookId).toArray()
    expect(image).toMatchObject({ bookId, no: 0, type: 'image/png', width: 1000, height: 1480 })
    expect(image!.data).toBeInstanceOf(Blob)
    expect(image!.data.size).toBe(33)
    expect(image!.data.type).toBe('image/png')
  })

  it('超过 100MB 的 epub 直接拒绝', async () => {
    const db = freshDb()
    const arrayBuffer = vi.fn(async () => new ArrayBuffer(0))
    await expect(importBook(db, { name: 'big.epub', size: MAX_EPUB_BYTES + 1, arrayBuffer }, '群')).rejects.toMatchObject({
      reason: 'tooLarge',
      message: 'epub 文件超过 100MB，不能导入',
    })
    expect(arrayBuffer).not.toHaveBeenCalled()
  })

  it('存储空间不够时说清楚原因', async () => {
    const db = freshDb()
    const full = Object.assign(new Error('full'), { name: 'QuotaExceededError' })
    vi.spyOn(db, 'transaction').mockImplementation((() => Promise.reject(full)) as never)
    await expect(importBook(db, fileOf('a.txt', '第一章\n正文。'), '群')).rejects.toMatchObject({ reason: 'noSpace' })
  })
})

describe('deleteBook', () => {
  it('只删这一本书的章节、人物和消息', async () => {
    const db = freshDb()
    const a = await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    const b = await importBook(db, fileOf('b.txt', '第一章\n乙。'), '群')
    const [chapter] = await chaptersOf(db, a)
    await db.messages.add({ bookId: a, chapterId: chapter!.id, seq: 0, sub: 0, unitIds: [1], kind: 'narration', text: '甲。', speakerId: null })

    await deleteBook(db, a)
    expect(await db.books.get(a)).toBeUndefined()
    expect(await db.chapters.where('bookId').equals(a).count()).toBe(0)
    expect(await db.characters.where('bookId').equals(a).count()).toBe(0)
    expect(await db.messages.count()).toBe(0)
    expect(await chaptersOf(db, b)).toHaveLength(1)
    expect(await db.characters.where('bookId').equals(b).count()).toBe(1)
  })

  it('插图也一起删（计划 12）', async () => {
    const db = freshDb()
    const a = await importBook(db, fileOf('a.epub', ''), '群', { prepare: epubOf(imageLine(0), [fakeImage(0)]) })
    const b = await importBook(db, fileOf('b.epub', ''), '群', { prepare: epubOf(imageLine(0), [fakeImage(0)]) })
    await deleteBook(db, a)
    expect(await db.images.where('bookId').equals(a).count()).toBe(0)
    expect(await db.images.where('bookId').equals(b).count()).toBe(1)
    expect(await db.characters.where('bookId').equals(b).count()).toBe(1)
  })

  it('换过的头像也一起删，别的书的和你自己的不动（换头像）', async () => {
    const db = freshDb()
    const a = await importBook(db, fileOf('a.txt', '第一章\n甲。'), '群')
    const b = await importBook(db, fileOf('b.txt', '第一章\n乙。'), '群')
    const jpeg = new Blob([new Uint8Array([1])], { type: 'image/jpeg' })
    await db.avatars.bulkPut([
      { id: 'ca', bookId: a, image: jpeg },
      { id: 'cb', bookId: b, image: jpeg },
      { id: 'me', bookId: '', image: jpeg },
    ])
    await deleteBook(db, a)
    expect((await db.avatars.toArray()).map((r) => r.id).sort()).toEqual(['cb', 'me'])
  })
})
