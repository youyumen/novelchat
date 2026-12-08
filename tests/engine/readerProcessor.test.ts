import { describe, expect, it } from 'vitest'
import type { ChatResult } from '../../src/core/ai/chat'
import { chaptersOf, messagesOf } from '../../src/db/queries'
import { INSTANT } from '../../src/core/read/speed'
import { saveSendSpeed } from '../../src/db/settings'
import { importBook } from '../../src/engine/books'
import { Processor } from '../../src/engine/processor'
import { Reader } from '../../src/engine/reader'
import { errReply, fileOf, freshDb, okReply, plainReply, withKey } from './helpers'
import { FakeClock, IMPORTED_AT, shown, THREE } from './readerHelpers'

/** 真的预处理队列 + 假 AI（reply 决定每次怎么回）+ Reader */
async function together(reply: (messages: Parameters<typeof plainReply>[0]) => ChatResult) {
  const db = freshDb()
  await withKey(db)
  const bookId = await importBook(db, fileOf('书.txt', THREE), '群', { now: () => IMPORTED_AT, random: () => 0.5 })
  const processor = new Processor({ db, chat: async (_ai, messages) => reply(messages), sleep: async () => {} })
  const reader = new Reader({ db, queue: processor, clock: new FakeClock(IMPORTED_AT) })
  const idle = async () => {
    await processor.whenIdle()
    await reader.settled()
  }
  return { db, bookId, processor, reader, idle }
}

describe('Reader 和预处理队列一起', () => {
  it('打开就开始处理，存好一批就发出来', async () => {
    const { db, bookId, reader, idle } = await together((m) => okReply(plainReply(m)))
    await saveSendSpeed(db, INSTANT)
    await reader.open(bookId)
    await idle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '正文一。', '【第二章 雨】', '正文二。', '【第三章 晴】', '正文三。'])
  })

  it('Key 不对时"继续"显示感叹号；改好以后点一下，接着做完发出来', async () => {
    let fail = true
    const { db, bookId, reader, idle } = await together((m) => (fail ? errReply('auth') : okReply(plainReply(m))))
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await idle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续 !'])
    fail = false
    const [first] = await chaptersOf(db, bookId)
    await reader.retry((await messagesOf(db, first!.id))[0]!.id)
    await idle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '我:@所有人 继续', '正文一。'])
  })
})
