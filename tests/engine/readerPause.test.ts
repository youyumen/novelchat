import { describe, expect, it } from 'vitest'
import { INSTANT } from '../../src/core/read/speed'
import { messagesOf } from '../../src/db/queries'
import { saveSendSpeed } from '../../src/db/settings'
import { importBook } from '../../src/engine/books'
import { previewOf } from '../../src/engine/library'
import { Reader } from '../../src/engine/reader'
import { fileOf } from './helpers'
import { fillBatch, IMPORTED_AT, setup, shown, THREE } from './readerHelpers'

describe('Reader：停、继续', () => {
  it('发"停"：小助手回一句，不再往下发；发"继续"只是恢复，下一条从头等，不马上全部发出来', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。', '天晴了。'])
    await reader.open(bookId)
    await wait(1000)
    await wait(400)
    await reader.send('@所有人 停')
    expect(reader.paused).toBe(true)
    expect(clock.waits).toEqual([])
    await wait(60_000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 停', '回:好的，先停下。要接着发，打 @ 选“继续”'])

    await reader.send('@所有人 继续')
    expect(reader.paused).toBe(false)
    expect(clock.waits).toEqual([1000])
    await wait(1000)
    expect(shown(reader).slice(4)).toEqual(['我:@所有人 继续', '雨停了。'])
  })

  it('"停下"也一样；已经停着再发"停"，小助手照样回，还是停着', async () => {
    const { bookId, reader } = await setup(THREE)
    await reader.open(bookId)
    await reader.send('@所有人 停下')
    await reader.send('@所有人 停')
    expect(reader.paused).toBe(true)
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 停下', '回:好的，先停下。要接着发，打 @ 选“继续”', '我:@所有人 停', '回:好的，先停下。要接着发，打 @ 选“继续”'])
  })

  it('停存在书上：关掉 App 再打开还是停着；每本书单独停', async () => {
    const { db, bookId, chapters, queue, clock, reader } = await setup(THREE)
    const other = await importBook(db, fileOf('书2.txt', THREE), '群2', { now: () => IMPORTED_AT, random: () => 0.5 })
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await reader.send('@所有人 停')
    expect((await db.books.get(bookId))!.paused).toBe(true)

    const again = new Reader({ db, queue, clock })
    await again.open(bookId)
    expect(again.paused).toBe(true)
    expect(clock.waits).toEqual([])

    await again.open(other)
    expect(again.paused).toBe(false)
    await again.open(bookId)
    await again.send('@所有人 继续')
    expect((await db.books.get(bookId))!.paused).toBeUndefined()
  })

  it('停着时发感言、快点：还是停着，速度照改', async () => {
    const { db, bookId, chapters, clock, reader } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await reader.send('@所有人 停')
    await reader.send('好看')
    await reader.send('@所有人 快点')
    expect(reader.paused).toBe(true)
    expect(reader.speed).toBe(12)
    expect(clock.waits).toEqual([])
  })

  it('速度是"立刻"也不发；恢复后生成好的马上全部发出来', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    await saveSendSpeed(db, INSTANT)
    await reader.open(bookId)
    await reader.send('@所有人 停')
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    queue.batchDone(bookId, chapters[0]!.id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 停', '回:好的，先停下。要接着发，打 @ 选“继续”'])
    await reader.send('@所有人 继续')
    await settle()
    expect(shown(reader).slice(3)).toEqual(['我:@所有人 继续', '夜深了。', '雨停了。'])
  })

  it('停只管按速度发：停着时跳到没进群的章节，那一章照样马上显示，之后还是停着', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    await fillBatch(db, chapters[2]!.id, 0, ['天晴了。', '走吧。'])
    await reader.open(bookId)
    await reader.send('@所有人 停')
    await reader.jumpTo(chapters[2]!.id)
    await settle()
    expect(shown(reader).slice(3)).toEqual(['【第三章 晴】', '我:@所有人 从第三章开始', '天晴了。', '走吧。'])
    expect(reader.paused).toBe(true)
    expect(queue.requests).toEqual([])
  })
})

describe('Reader：打字时暂停', () => {
  it('打字时不发；打完下一条从头等', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(600)
    reader.setTyping(true)
    expect(clock.waits).toEqual([])
    await wait(60_000)
    expect(shown(reader)).toEqual([])
    reader.setTyping(false)
    expect(clock.waits).toEqual([1000])
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。'])
  })

  it('打字结束了，书还停着就还是不发', async () => {
    const { db, bookId, chapters, clock, reader } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    reader.setTyping(true)
    await reader.send('@所有人 停')
    reader.setTyping(false)
    expect(clock.waits).toEqual([])
  })

  it('换了一本书，打字暂停就没了', async () => {
    const { db, bookId, chapters, clock, reader } = await setup(THREE)
    const other = await importBook(db, fileOf('书2.txt', THREE), '群2', { now: () => IMPORTED_AT, random: () => 0.5 })
    const otherFirst = (await db.chapters.where('bookId').equals(other).sortBy('index'))[0]!
    await fillBatch(db, otherFirst.id, 0, ['下雨了。'])
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    reader.setTyping(true)
    await reader.open(other)
    expect(clock.waits).toEqual([1000])
  })
})

describe('Reader：拍一拍', () => {
  it('灰字接在已经发出的最后一条后面；没停就停，停着就继续；小助手不回', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['林晚：你好', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    const linWan = reader.timeline().flatMap((i) => (i.type === 'message' ? [i.message.speakerId] : []))[0]!
    await reader.pat(linWan)
    expect(reader.paused).toBe(true)
    expect(clock.waits).toEqual([])
    await reader.pat('me')
    expect(reader.paused).toBe(false)
    expect(clock.waits).toEqual([1000])
    await reader.pat(null)
    expect(reader.paused).toBe(true)
    expect(shown(reader)).toEqual(['【第一章 夜】', '+林晚', '你好', '我拍了拍“林晚”', '我拍了拍自己', '我拍了拍“某人”'])
    const stored = await messagesOf(db, chapters[0]!.id)
    expect(stored.slice(1, 4).map((m) => [m.seq, m.sub, m.kind, m.text, m.targetId])).toEqual([
      [0, 1, 'pat', '林晚', linWan],
      [0, 2, 'pat', '', 'me'],
      [0, 3, 'pat', '某人', undefined],
    ])
  })

  it('不算新消息；聊天列表的最后一条是灰字', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.savePosition((await messagesOf(db, chapters[0]!.id))[0]!.id)
    await reader.pat('me')
    expect(reader.unread()).toEqual({ count: 0, lastId: null })
    const [, pat] = await messagesOf(db, chapters[0]!.id)
    expect(previewOf(pat!, [])).toBe('我拍了拍自己')
    expect(previewOf({ ...pat!, targetId: 'x', text: '林晚' }, [])).toBe('我拍了拍“林晚”')
  })

  it('书没打开：什么都不做', async () => {
    const { reader } = await setup(THREE)
    await reader.pat('me')
    expect(reader.paused).toBe(false)
  })
})

describe('Reader：预处理范围跟着读到的章节', () => {
  it('读进新的一章才叫预处理接着排；同一章里往下读不叫', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    await saveSendSpeed(db, INSTANT)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await fillBatch(db, chapters[1]!.id, 0, ['下雨了。'])
    await reader.open(bookId)
    await settle()
    const [a, b] = await messagesOf(db, chapters[0]!.id)
    await reader.savePosition(a!.id)
    expect(queue.nudges).toBe(1)
    await reader.savePosition(b!.id)
    expect(queue.nudges).toBe(1)
    await reader.savePosition((await messagesOf(db, chapters[1]!.id))[0]!.id)
    expect(queue.nudges).toBe(2)
  })
})
