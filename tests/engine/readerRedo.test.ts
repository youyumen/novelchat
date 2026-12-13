import { describe, expect, it } from 'vitest'
import type { MessageDraft } from '../../src/core/model'
import { messagesOf } from '../../src/db/queries'
import type { NovelDb } from '../../src/db/schema'
import { commitBatch, loadCharacters } from '../../src/engine/commit'
import { Reader } from '../../src/engine/reader'
import { fillBatch, setup, shown, THREE } from './readerHelpers'

/** 整章重来的新结果：每项一条旁白，带着原文小块 */
async function freshBatch(db: NovelDb, chapterId: string, batch: number, lines: [number[], string][]): Promise<void> {
  const chapter = (await db.chapters.get(chapterId))!
  const narrator = (await loadCharacters(db, chapter.bookId)).find((c) => c.isNarrator)!
  const messages = lines.map(([unitIds, text]): MessageDraft => ({ unitIds, kind: 'narration', text, speakerId: narrator.id }))
  await commitBatch(db, chapterId, batch, { kind: 'ai', output: { messages, newCharacters: [], characterUpdates: [] } })
}

const texts = async (db: NovelDb, chapterId: string) => (await messagesOf(db, chapterId)).map((m) => m.text)

describe('Reader：@所有人 重来（需求 AI-08）', () => {
  it('还没发进群的批都删掉重做，发了一部分的那一批和已经发的不动；之后和"继续"一样马上发', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const [one, two] = [chapters[0]!.id, chapters[1]!.id]
    await db.chapters.update(one, { batchCount: 2 })
    await fillBatch(db, one, 0, ['夜深了。', '雨停了。'])
    await fillBatch(db, one, 1, ['天亮了。'])
    await fillBatch(db, two, 0, ['下雨了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 重来')
    expect(await texts(db, one)).toEqual(['夜深了。', '@所有人 重来', '雨停了。'])
    expect(await texts(db, two)).toEqual([])
    expect(await db.chapters.get(one)).toMatchObject({ doneBatches: [0], status: 'pending' })
    expect(await db.chapters.get(two)).toMatchObject({ doneBatches: [], status: 'pending' })
    expect(queue.requests).toEqual([one])
    expect(queue.nudges).toBe(1)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 重来', '雨停了。'])

    await fillBatch(db, one, 1, ['天亮了！'])
    queue.batchDone(bookId, one)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 重来', '雨停了。', '天亮了！'])
  })

  it('正在发的那一章要等重做的批：你这条转圈，好了马上发出来，转圈去掉', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const one = chapters[0]!.id
    await db.chapters.update(one, { batchCount: 2 })
    await fillBatch(db, one, 0, ['夜深了。'])
    await fillBatch(db, one, 1, ['雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 重来')
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 重来 …'])
    await fillBatch(db, one, 1, ['雨停了！'])
    queue.batchDone(bookId, one)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 重来', '雨停了！'])
  })

  it('没有能重做的：当感言留下，小助手回一句', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 重来')
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 重来', '回:后面还没有处理好的，不用重来'])
  })
})

describe('Reader：@所有人 第N章重来（需求 AI-08）', () => {
  it('没有这一章、没填数字、还没处理过：当感言，小助手回一句', async () => {
    const { db, bookId, chapters, reader, wait } = await setup(THREE)
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 第9章重来')
    await reader.send('@所有人 第章重来')
    await reader.send('@所有人 第2章重来')
    expect(shown(reader).slice(2)).toEqual([
      '我:@所有人 第9章重来',
      '回:没有第 9 章，这本书一共 3 章',
      '我:@所有人 第章重来',
      '回:填上第几章再发',
      '我:@所有人 第2章重来',
      '回:第 2 章还没处理，不用重来',
    ])
  })

  it('这一章还没进群：整章删掉重做，你这条不转圈', async () => {
    const { db, bookId, chapters, queue, reader, wait } = await setup(THREE)
    const two = chapters[1]!.id
    await fillBatch(db, chapters[0]!.id, 0, ['夜深了。', '雨停了。'])
    await fillBatch(db, two, 0, ['下雨了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 第2章重来')
    expect(await texts(db, two)).toEqual([])
    expect(await db.chapters.get(two)).toMatchObject({ doneBatches: [], status: 'pending' })
    expect(queue.redos).toEqual([])
    expect(queue.nudges).toBe(1)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 第2章重来'])
  })

  it('已经进群：新结果先存着，旧的照常发、你这条一直转圈；全好了一次换上，你的消息放回原处，转圈去掉', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const one = chapters[0]!.id
    await fillBatch(db, one, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('嗯')
    await reader.send('@所有人 第1章重来')
    expect(queue.redos).toEqual([one])
    expect((await db.chapters.get(one))!.redo).toEqual({ batches: [0], results: [] })
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:嗯', '我:@所有人 第1章重来 …'])
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:嗯', '我:@所有人 第1章重来 …', '雨停了。'])

    await freshBatch(db, one, 0, [[[1, 2], '夜深了，雨停了。']])
    queue.batchDone(bookId, one)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了，雨停了。', '我:嗯', '我:@所有人 第1章重来'])
    const chapter = (await db.chapters.get(one))!
    expect(chapter.sentCount).toBe(3)
    expect(chapter.redo).toBeUndefined()
    queue.finish(one)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了，雨停了。', '我:嗯', '我:@所有人 第1章重来'])
  })

  it('正在发的那一章：还没发的批照常重做、好了按速度发；发了的批等全好了换上', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const one = chapters[0]!.id
    await db.chapters.update(one, { batchCount: 2 })
    await fillBatch(db, one, 0, ['夜深了。'])
    await fillBatch(db, one, 1, ['雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 第1章重来')
    expect(await texts(db, one)).toEqual(['夜深了。', '@所有人 第1章重来'])
    expect(await db.chapters.get(one)).toMatchObject({ doneBatches: [0], redo: { batches: [0], results: [] } })

    await fillBatch(db, one, 1, ['雨停了！'])
    queue.batchDone(bookId, one)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 第1章重来 …'])
    await wait(1000)
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 第1章重来 …', '雨停了！'])

    await freshBatch(db, one, 0, [[[1], '夜深了！']])
    queue.batchDone(bookId, one)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了！', '我:@所有人 第1章重来', '雨停了！'])
  })

  it('停下了：转圈变感叹号；点感叹号接着做', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const one = chapters[0]!.id
    await fillBatch(db, one, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 第1章重来')
    queue.finish(one, { ok: false, error: { kind: 'network' } })
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 第1章重来 !'])

    const mine = (await messagesOf(db, one)).find((m) => m.kind === 'mine')!
    await reader.retry(mine.id)
    expect(queue.redos).toEqual([one, one])
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 第1章重来 …'])
    await freshBatch(db, one, 0, [[[1], '夜深了！'], [[2], '雨停了！']])
    queue.batchDone(bookId, one)
    await settle()
    expect(shown(reader)).toEqual(['【第一章 夜】', '夜深了！', '我:@所有人 第1章重来'])
  })

  it('关掉再打开：没做完的接着做；全好了还没换上的，打开时换上', async () => {
    const { db, bookId, chapters, clock, queue, reader, wait } = await setup(THREE)
    const one = chapters[0]!.id
    await fillBatch(db, one, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 第1章重来')

    const again = new Reader({ db, queue, clock })
    await again.open(bookId)
    await again.settled()
    expect(queue.redos).toEqual([one, one])
    expect(shown(again)).toEqual(['【第一章 夜】', '夜深了。', '我:@所有人 第1章重来 …'])

    await freshBatch(db, one, 0, [[[1], '夜深了！'], [[2], '雨停了！']])
    const third = new Reader({ db, queue, clock })
    await third.open(bookId)
    await third.settled()
    expect(shown(third)).toEqual(['【第一章 夜】', '夜深了！', '我:@所有人 第1章重来'])
    expect(queue.redos).toEqual([one, one])
  })

  it('换了章也一直转圈，后台做完换上才去掉', async () => {
    const { db, bookId, chapters, queue, reader, settle, wait } = await setup(THREE)
    const one = chapters[0]!.id
    await fillBatch(db, one, 0, ['夜深了。', '雨停了。'])
    await reader.open(bookId)
    await wait(1000)
    await reader.send('@所有人 第1章重来')
    await reader.jumpTo(chapters[2]!.id)
    expect((await messagesOf(db, one)).find((m) => m.kind === 'mine')!.sendState).toBe('sending')
    await freshBatch(db, one, 0, [[[1], '夜深了！'], [[2], '雨停了！']])
    queue.batchDone(bookId, one)
    await settle()
    expect(await texts(db, one)).toEqual(['夜深了！', '@所有人 第1章重来', '雨停了！'])
    expect((await messagesOf(db, one)).find((m) => m.kind === 'mine')!.sendState).toBeUndefined()
  })
})
