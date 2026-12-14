import { describe, expect, it } from 'vitest'
import { DEFAULT_SPEED, INSTANT } from '../../src/core/read/speed'
import { saveSendSpeed } from '../../src/db/settings'
import { importBook } from '../../src/engine/books'
import { fileOf } from './helpers'
import { fillBatch, IMPORTED_AT, setup, shown, THREE } from './readerHelpers'

describe('Reader：打开', () => {
  it('打开一本书：预处理换到这本书，记下打开的时间；还没发过消息时聊天记录是空的', async () => {
    const { db, bookId, chapters, clock, queue, reader } = await setup(THREE)
    await reader.open(bookId)
    expect(reader.bookId).toBe(bookId)
    expect(queue.books).toEqual([bookId])
    expect((await db.books.get(bookId))!.lastReadAt).toBe(clock.now())
    expect(shown(reader)).toEqual([])
    expect(reader.members().map((c) => c.name)).toEqual(['小助手'])
    expect(reader.chapterList()).toEqual([
      { id: chapters[0]!.id, title: '第一章 夜', inGroup: false, current: true, read: true },
      { id: chapters[1]!.id, title: '第二章 雨', inGroup: false, current: false, read: false },
      { id: chapters[2]!.id, title: '第三章 晴', inGroup: false, current: false, read: false },
    ])
  })

  it('打开一本不存在的书什么都不做', async () => {
    const { queue, reader } = await setup(THREE)
    await reader.open('没有这本书')
    expect(reader.bookId).toBeNull()
    expect(queue.books).toEqual([])
  })

  it('再打开已经打开的这本书：不重来，等着的这一条接着等', async () => {
    const { db, bookId, chapters, clock, queue, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(400)
    expect(clock.waits).toEqual([600])
    await reader.open(bookId)
    expect(clock.waits).toEqual([600])
    expect(queue.books).toEqual([bookId])
    await wait(600)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。'])
  })

  it('再打开已经打开的这本书："继续"以后还要来的几批照样马上发；打开的时间更新', async () => {
    const { db, bookId, chapters, clock, queue, reader, settle, wait } = await setup(THREE)
    const id = chapters[0]!.id
    await db.chapters.update(id, { batchCount: 2 })
    await fillBatch(db, id, 0, ['夜深了。'])
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。'])
    await wait(5000)
    await reader.open(bookId)
    expect((await db.books.get(bookId))!.lastReadAt).toBe(clock.now())
    await fillBatch(db, id, 1, ['雨停了。'])
    queue.batchDone(bookId, id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。', '雨停了。'])
    expect(clock.waits).toEqual([])
  })

  it('打开一本不存在的书：正在读的这本不受影响', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await reader.open('没有这本书')
    expect(reader.bookId).toBe(bookId)
    expect(clock.waits).toEqual([1000])
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。'])
  })

  it('启动时打开最近读的那本书', async () => {
    const { db, bookId, reader } = await setup(THREE)
    const other = await importBook(db, fileOf('书2.txt', THREE), '群2', { now: () => IMPORTED_AT, random: () => 0.5 })
    await db.books.update(bookId, { lastReadAt: IMPORTED_AT + 1000 })
    await db.books.update(other, { lastReadAt: IMPORTED_AT + 2000 })
    await reader.openLatest()
    expect(reader.bookId).toBe(other)
  })

  it('启动时打开最近读的书，界面先打开了别的书就不换', async () => {
    const { db, bookId, reader } = await setup(THREE)
    const other = await importBook(db, fileOf('书2.txt', THREE), '群2', { now: () => IMPORTED_AT, random: () => 0.5 })
    await db.books.update(bookId, { lastReadAt: IMPORTED_AT + 2000 })
    await db.books.update(other, { lastReadAt: IMPORTED_AT + 1000 })
    const opening = reader.open(other)
    const latest = reader.openLatest()
    await Promise.all([opening, latest])
    expect(reader.bookId).toBe(other)
  })

  it('关上：不再发，预处理也停下', async () => {
    const { db, bookId, chapters, clock, queue, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await reader.close()
    expect(reader.bookId).toBeNull()
    expect(queue.books).toEqual([bookId, null])
    expect(clock.waits).toEqual([])
    await wait(10_000)
    expect((await db.chapters.get(chapters[0]!.id))!.sentCount).toBe(0)
  })
})

describe('Reader：按速度发消息', () => {
  it('每条等一样久，不看字数；人物第一次说话前有进群提示', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了，窗外的雨一直没有停。', '林晚：嗯'])
    await reader.open(bookId)
    await wait(999)
    expect(shown(reader)).toEqual([])
    await wait(1) // 测试的速度是每条 1 秒
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了，窗外的雨一直没有停。'])
    await wait(999)
    expect(shown(reader)).toHaveLength(2)
    await wait(1) // 一个字也是 1 秒
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了，窗外的雨一直没有停。', '+林晚', '嗯'])
    expect((await db.chapters.get(chapters[0]!.id))!.sentCount).toBe(2)
  })

  it('按档位等：默认 3 秒，最慢 8 秒，最快 0.5 秒；"立刻"打开就全部发出来', async () => {
    for (const [speed, first] of [[DEFAULT_SPEED, 3000], [0, 8000], [12, 500]] as const) {
      const { db, bookId, chapters, clock, reader } = await setup(THREE)
      await saveSendSpeed(db, speed)
      await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
      await reader.open(bookId)
      expect(reader.speed).toBe(speed)
      expect(clock.waits).toEqual([first])
    }
    const { db, bookId, chapters, reader, settle } = await setup(THREE)
    await saveSendSpeed(db, INSTANT)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '林晚：你好'])
    await reader.open(bookId)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '+林晚', '你好'])
  })

  it('切到后台就不发；回到前台从头等这一条，离开的时间不补发', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '林晚：你好'])
    await reader.open(bookId)
    await wait(500)
    reader.setForeground(false)
    expect(clock.waits).toEqual([])
    await wait(60_000)
    expect(shown(reader)).toEqual([])
    reader.setForeground(true)
    expect(clock.waits).toEqual([1000])
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。'])
  })

  it('发到还没生成的地方就等着；这一章存好下一批后接着发', async () => {
    const { db, bookId, chapters, clock, queue, reader, wait } = await setup(THREE)
    const id = chapters[0]!.id
    await db.chapters.update(id, { batchCount: 2 })
    await fillBatch(db, id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。'])
    expect(clock.waits).toEqual([])
    await fillBatch(db, id, 1, ['雨停了。'])
    queue.batchDone(bookId, id)
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '雨停了。'])
  })

  it('后面的批先存好也不能先发：要等前面的批', async () => {
    const { db, bookId, chapters, clock, queue, reader, wait } = await setup(THREE)
    const id = chapters[0]!.id
    await db.chapters.update(id, { batchCount: 2 })
    await reader.open(bookId)
    await fillBatch(db, id, 1, ['雨停了。'])
    queue.batchDone(bookId, id)
    await wait(5000)
    expect(shown(reader)).toEqual([])
    expect(clock.waits).toEqual([])
    await fillBatch(db, id, 0, ['夜深了。'])
    queue.batchDone(bookId, id)
    await wait(2000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '雨停了。'])
  })

  it('别的章节存好一批，正在等的这一条不用重新等；别的书的不管', async () => {
    const { db, bookId, chapters, clock, queue, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(300)
    await fillBatch(db, chapters[1]!.id, 0, ['下雨了。'])
    queue.batchDone(bookId, chapters[1]!.id)
    queue.batchDone('别的书', chapters[0]!.id)
    await wait(0)
    expect(clock.waits).toEqual([700])
  })
})

describe('Reader：换章', () => {
  it('一章发完接着发下一章：换章时预处理跟着换', async () => {
    const { db, bookId, chapters, queue, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await fillBatch(db, chapters[1]!.id, 0, ['下雨了。'])
    await reader.open(bookId)
    await wait(1000)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[1]!.id)
    expect(queue.refreshes).toBe(1)
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第二章 雨】', '下雨了。'])
    // 第二章也发完了，正在发的换成第三章（还没进群）；还没记过阅读位置时，高亮正在发的那一章
    expect(reader.chapterList().map((c) => [c.inGroup, c.current])).toEqual([[true, false], [true, false], [false, true]])
  })

  it('下一章还没生成就等着，生成好了接着发', async () => {
    const { db, bookId, chapters, queue, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(1000)
    await fillBatch(db, chapters[1]!.id, 0, ['下雨了。'])
    queue.batchDone(bookId, chapters[1]!.id)
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第二章 雨】', '下雨了。'])
  })

  it('以前整章发过的章节不再发，直接显示出来，接着发后面没发完的', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    for (const [i, text] of ['夜深了。', '下雨了。', '天晴了。'].entries()) await fillBatch(db, chapters[i]!.id, 0, [text])
    await db.chapters.update(chapters[1]!.id, { sentCount: 1 }) // 以前跳到过第二章，读完了
    await reader.open(bookId)
    expect(shown(reader)).toEqual([]) // 排在正在发的那一章后面，先不显示
    await wait(1000)
    expect((await db.books.get(bookId))!.activeChapterId).toBe(chapters[2]!.id)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第二章 雨】', '下雨了。'])
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '【第二章 雨】', '下雨了。', '【第三章 晴】', '天晴了。'])
  })

  it('最后一章发完就停下', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup('第一章\n正文。')
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await wait(1000)
    await wait(10_000)
    expect(shown(reader)).toEqual(['【第一章】', '夜深了。'])
    expect(clock.waits).toEqual([])
  })
})
