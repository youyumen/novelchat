import { describe, expect, it } from 'vitest'
import { messagesOf } from '../../src/db/queries'
import { bookSummaries, previewOf } from '../../src/engine/library'
import type { MessageRow } from '../../src/db/schema'
import { fillBatch, setup, shown, THREE } from './readerHelpers'

describe('Reader：改群名（计划 8）', () => {
  it('改了群名；灰字接在已经发出的最后一条后面，正在等的那一条不用重新等', async () => {
    const { db, bookId, chapters, clock, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '林晚：你好'])
    await reader.open(bookId)
    await wait(1000)
    await wait(300)
    await reader.rename(bookId, ' 周末羽毛球 ')
    expect(clock.waits).toEqual([700])
    await wait(700)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '改名:周末羽毛球', '+林晚', '你好'])
    expect(reader.groupName).toBe('周末羽毛球')
    expect((await db.books.get(bookId))!.groupName).toBe('周末羽毛球')
    const stored = await messagesOf(db, chapters[0]!.id)
    expect(stored.map((m) => [m.seq, m.sub, m.kind, m.text])).toEqual([
      [0, 0, 'narration', '夜深了。'],
      [0, 1, 'rename', '周末羽毛球'],
      [1, 0, 'dialogue', '你好'],
    ])
  })

  it('空的、和现在一样、不是打开着的那本书：都不改', async () => {
    const { db, bookId, reader } = await setup(THREE)
    await reader.open(bookId)
    await reader.rename(bookId, '  ')
    await reader.rename(bookId, ' 群 ')
    await reader.rename('别的书', '新名字')
    expect(shown(reader)).toEqual([])
    expect(reader.groupName).toBe('群')
    expect((await db.books.get(bookId))!.groupName).toBe('群')
    expect(await db.messages.count()).toBe(0)
  })

  it('书没打开：不改', async () => {
    const { db, bookId, reader } = await setup(THREE)
    await reader.rename(bookId, '新名字')
    expect((await db.books.get(bookId))!.groupName).toBe('群')
    expect(await db.messages.count()).toBe(0)
  })

  it('这一章还没消息时排在最前面；AI 后来存好的消息排在它后面，灰字还在', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const id = chapters[0]!.id
    await reader.open(bookId)
    await reader.rename(bookId, '新名字')
    expect(shown(reader)).toEqual(['【第一章 夜】', '改名:新名字'])
    await fillBatch(db, id, 0, ['夜深了。'])
    queue.batchDone(bookId, id)
    await settle()
    await wait(5000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '改名:新名字', '夜深了。'])
  })

  it('不算新消息；聊天列表的群名和最后一条跟着变', async () => {
    const { db, bookId, chapters, reader, settle } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '林晚：你好'])
    await reader.open(bookId)
    await reader.send('@所有人 继续')
    await settle()
    const last = (await messagesOf(db, chapters[0]!.id)).at(-1)!
    await reader.savePosition(last.id)
    await reader.rename(bookId, '新名字')
    expect(reader.unread().count).toBe(0)
    const [summary] = await bookSummaries(db)
    expect(summary).toMatchObject({ groupName: '新名字', preview: '你修改群名为“新名字”' })
  })
})

describe('previewOf', () => {
  it('改群名的灰字不带名字', () => {
    const m = { id: 1, bookId: 'b', chapterId: 'c', seq: 0, sub: 1, unitIds: [], kind: 'rename', text: '新名字', speakerId: null } satisfies MessageRow
    expect(previewOf(m, [])).toBe('你修改群名为“新名字”')
  })
})
