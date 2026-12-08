import { describe, expect, it } from 'vitest'
import { messagesOf } from '../../src/db/queries'
import { DEFAULT_SPEED, INSTANT } from '../../src/core/read/speed'
import { getSettings, saveSendSpeed } from '../../src/db/settings'
import { Reader } from '../../src/engine/reader'
import { fillBatch, setup, shown, TEST_SPEED, THREE } from './readerHelpers'

describe('Reader：感言', () => {
  it('不是指令的都是感言：接在已经发出的最后一条后面，正在等的那一条不用重新等', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '林晚：你好'])
    await reader.open(bookId)
    await wait(1000)
    await wait(300)
    await reader.send('继续读吧')
    expect(clock.waits).toEqual([700])
    await wait(700)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:继续读吧', '+林晚', '你好'])
    const stored = await messagesOf(db, chapters[0]!.id)
    expect(stored.map((m) => [m.seq, m.sub, m.kind])).toEqual([[0, 0, 'narration'], [0, 1, 'mine'], [1, 0, 'dialogue']])
  })

  it('这一章一条都还没发时，感言排在这一章最前面，这一章就算进群了', async () => {
    const { bookId, chapters, reader } = await setup(THREE)
    await reader.open(bookId)
    await reader.send(' 好期待 ')
    await reader.send('好期待')
    expect(shown(reader)).toEqual(['【第一章 夜】', '我: 好期待 ', '我:好期待'])
    expect(reader.chapterList()[0]).toMatchObject({ id: chapters[0]!.id, inGroup: true })
  })

  it('只有空白的不发', async () => {
    const { bookId, reader } = await setup(THREE)
    await reader.open(bookId)
    await reader.send('  \n ')
    expect(shown(reader)).toEqual([])
  })
})

describe('Reader：快点、慢点', () => {
  it('快一档、慢一档，存下来；小助手回现在的速度；正在等的这一条按新速度重新等', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await saveSendSpeed(db, DEFAULT_SPEED)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(300)
    await reader.send('@所有人 快点')
    expect(reader.speed).toBe(7)
    expect((await getSettings(db)).sendSpeed).toBe(7)
    expect(clock.waits).toEqual([2500])
    await reader.send(' @所有人 慢点 ')
    expect(reader.speed).toBe(DEFAULT_SPEED)
    expect(clock.waits).toEqual([3000])
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 快点', '回:收到，现在每 2.5 秒一条', '我: @所有人 慢点 ', '回:收到，现在每 3 秒一条'])
  })

  it('小助手的回复是旁白说的，排在你那条后面，不算新消息', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.savePosition((await messagesOf(db, chapters[0]!.id))[0]!.id)
    await reader.send('@所有人 快点')
    const stored = await messagesOf(db, chapters[0]!.id)
    const narrator = reader.members().find((c) => c.isNarrator)!
    expect(stored.map((m) => [m.seq, m.sub, m.kind, m.speakerId])).toEqual([
      [0, 0, 'narration', narrator.id],
      [0, 1, 'mine', null],
      [0, 2, 'reply', narrator.id],
      [1, 0, 'narration', narrator.id],
    ])
    expect(reader.unread()).toEqual({ count: 0, lastId: null })
  })

  it('换到"立刻"：能发的马上全部发出来；已经最快、最慢时不变，小助手说到头了', async () => {
    const { db, bookId, chapters, reader, settle } = await setup(THREE)
    await saveSendSpeed(db, 12)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await reader.send('@所有人 快点')
    await settle()
    expect(reader.speed).toBe(INSTANT)
    await reader.send('@所有人 快点')
    expect(reader.speed).toBe(INSTANT)
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 快点', '回:收到，现在有就马上发', '夜深了。', '雨停了。', '【第二章 雨】', '我:@所有人 快点', '回:已经最快了'])

    const slow = await setup(THREE)
    await saveSendSpeed(slow.db, 0)
    await slow.reader.open(slow.bookId)
    await slow.reader.send('@所有人 慢点')
    expect(slow.reader.speed).toBe(0)
    expect(shown(slow.reader)).toEqual(['【第一章 夜】', '我:@所有人 慢点', '回:已经最慢了，每 8 秒一条'])
  })
})

describe('Reader：继续', () => {
  it('这一章生成好的马上全部发出来；整章都好了就不用再要', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '林晚：你好'])
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。', '+林晚', '你好'])
    expect(queue.requests).toEqual([])
  })

  it('发完生成好的还有没生成的：让预处理先做这一章，后面生成好的也马上发', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    const id = chapters[0]!.id
    await db.chapters.update(id, { batchCount: 2 })
    await fillBatch(db, id, 0, ['夜深了。'])
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。'])
    expect(queue.requests).toEqual([id])
    await fillBatch(db, id, 1, ['雨停了。'])
    queue.batchDone(bookId, id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。', '雨停了。'])
  })

  it('一条都没生成好：你的消息旁边转圈，生成好了马上发，转圈去掉', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    const id = chapters[0]!.id
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续 …'])
    expect((await messagesOf(db, id))[0]!.sendState).toBe('sending')
    await fillBatch(db, id, 0, ['夜深了。'])
    queue.batchDone(bookId, id)
    queue.finish(id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。'])
    expect((await messagesOf(db, id))[0]!.sendState).toBeUndefined()
  })

  it('做不成就显示红色感叹号；点一下重新要，好了以后发出来', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    const id = chapters[0]!.id
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    queue.finish(id, { ok: false, error: { kind: 'network', message: '连不上' } })
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续 !'])
    const mine = (await messagesOf(db, id))[0]!
    expect(mine.sendState).toBe('failed')

    await reader.retry(mine.id)
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续 …'])
    expect(queue.requests).toEqual([id, id])
    await fillBatch(db, id, 0, ['夜深了。'])
    queue.batchDone(bookId, id)
    queue.finish(id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。'])
  })

  it('请求被取消（换了书）不算失败，还在转圈', async () => {
    const { bookId, chapters, queue, reader, settle } = await setup(THREE)
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    queue.finish(chapters[0]!.id, { ok: false, error: { kind: 'cancelled' } })
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续 …'])
  })

  it('感叹号的时候这一章已经好了（比如在后台做完了）：点一下就去掉感叹号，接着发', async () => {
    const { db, bookId, chapters, queue, reader, settle } = await setup(THREE)
    const id = chapters[0]!.id
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    queue.finish(id, { ok: false, error: { kind: 'network' } })
    await settle()
    reader.setForeground(false)
    await fillBatch(db, id, 0, ['夜深了。'])
    queue.batchDone(bookId, id)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续 !'])
    await reader.retry((await messagesOf(db, id))[0]!.id)
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续'])
    expect(queue.requests).toEqual([id])
    reader.setForeground(true)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。'])
  })
})

describe('Reader：重新打开', () => {
  it('重新打开后感叹号那一章已经生成好了：点一下去掉感叹号，生成好的马上发，不再按速度等', async () => {
    const { db, bookId, chapters, clock, queue, reader, settle } = await setup(THREE)
    const id = chapters[0]!.id
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    queue.finish(id, { ok: false, error: { kind: 'network' } })
    await settle()
    await reader.close() // 关掉 App
    await fillBatch(db, id, 0, ['夜深了。'])

    const again = new Reader({ db, queue, clock })
    await again.open(bookId)
    expect(shown(again)).toEqual(['【第一章 夜】', '我:@所有人 继续 !'])
    await again.retry((await messagesOf(db, id))[0]!.id)
    await again.settled()
    expect(shown(again)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。'])
    expect(clock.waits).toEqual([])
  })

  it('上次"继续"还在转圈：接着要，生成好了马上发', async () => {
    const { db, bookId, chapters, clock, queue, reader } = await setup(THREE)
    const id = chapters[0]!.id
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await reader.close() // 关掉 App

    const again = new Reader({ db, queue, clock })
    await again.open(bookId)
    expect(queue.requests).toEqual([id, id])
    await fillBatch(db, id, 0, ['夜深了。'])
    queue.batchDone(bookId, id)
    await again.settled()
    expect(shown(again)).toEqual(['【第一章 夜】', '我:@所有人 继续', '夜深了。'])
  })

  it('别的章节留下的转圈、感叹号去掉；正在发的这一章的感叹号留着', async () => {
    const { db, bookId, chapters, reader } = await setup(THREE)
    const [a, b] = [chapters[0]!.id, chapters[1]!.id]
    const mine = { bookId, unitIds: [], kind: 'mine' as const, speakerId: null }
    await db.messages.bulkAdd([
      { ...mine, chapterId: a, seq: -1, sub: 1, text: '继续', sendState: 'sending' },
      { ...mine, chapterId: b, seq: -1, sub: 1, text: '继续', sendState: 'failed' },
    ])
    await db.chapters.update(a, { sentCount: 1 })
    await db.chapters.update(b, { sentCount: 1 })
    await db.books.update(bookId, { activeChapterId: b })
    await reader.open(bookId)
    expect((await messagesOf(db, a))[0]!.sendState).toBeUndefined()
    expect((await messagesOf(db, b))[0]!.sendState).toBe('failed')
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:继续', '【第二章 雨】', '我:继续 !'])
  })

  it('上次转圈时这一章其实已经生成完了：去掉转圈，不用再要', async () => {
    const { db, bookId, chapters, queue, reader } = await setup('第一章\n正文。')
    const id = chapters[0]!.id
    await fillBatch(db, id, 0, ['夜深了。'])
    await db.messages.add({ bookId, chapterId: id, seq: 0, sub: 1, unitIds: [], kind: 'mine', text: '继续', speakerId: null, sendState: 'sending' })
    await db.chapters.update(id, { sentCount: 2 }) // 消息都发出去了，App 就关了，转圈没来得及去掉
    await reader.open(bookId)
    expect(shown(reader)).toEqual(['【第一章】', '夜深了。', '我:继续'])
    expect(queue.requests).toEqual([])
  })

  it('关上以后，之前的请求失败了也不管', async () => {
    const { db, bookId, chapters, queue, reader } = await setup(THREE)
    const id = chapters[0]!.id
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await reader.close()
    queue.finish(id, { ok: false, error: { kind: 'network' } })
    await reader.settled()
    expect((await messagesOf(db, id))[0]!.sendState).toBe('sending')
  })
})

describe('Reader：指令要带"@所有人"', () => {
  it('只发"快点""停""继续"是感言：速度、停都不变，小助手不回，不马上发', async () => {
    const { db, bookId, chapters, queue, reader } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。'])
    await reader.open(bookId)
    await reader.send('快点')
    await reader.send('停')
    await reader.send('继续')
    expect(reader.speed).toBe(TEST_SPEED)
    expect(reader.paused).toBe(false)
    expect(queue.requests).toEqual([])
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:快点', '我:停', '我:继续'])
  })
})
