import { describe, expect, it } from 'vitest'
import type { MessageDraft } from '../../src/core/model'
import { chaptersOf, messagesOf } from '../../src/db/queries'
import { importBook } from '../../src/engine/books'
import { batchNeedsWork, commitBatch, loadCharacters, pendingBatches, readyBatchCount, redoReady, type BatchResult } from '../../src/engine/commit'
import { fileOf, freshDb, TWO_BATCH_TEXT } from './helpers'

async function setup() {
  const db = freshDb()
  const bookId = await importBook(db, fileOf('书.txt', `第一章\n${TWO_BATCH_TEXT}`), '群')
  const [chapter] = await chaptersOf(db, bookId)
  const [narrator] = await loadCharacters(db, bookId)
  return { db, bookId, chapterId: chapter!.id, narratorId: narrator!.id }
}

const say = (text: string, speakerId: string | null, kind: MessageDraft['kind'] = 'narration'): MessageDraft => ({
  unitIds: [1],
  kind,
  text,
  speakerId,
})

describe('readyBatchCount', () => {
  it('从第 0 批起连着好了几批', () => {
    expect(readyBatchCount({ doneBatches: [] })).toBe(0)
    expect(readyBatchCount({ doneBatches: [0] })).toBe(1)
    expect(readyBatchCount({ doneBatches: [1] })).toBe(0)
    expect(readyBatchCount({ doneBatches: [0, 1, 3] })).toBe(2)
  })
})

describe('整章重来要做的批（需求 AI-08）', () => {
  const chapter = (doneBatches: number[], redo?: { batches: number[]; done: number[] }) => ({
    batchCount: 3,
    doneBatches,
    ...(redo ? { redo: { batches: redo.batches, results: redo.done.map((batch) => ({ batch, messages: null })) } } : {}),
  })

  it('没存过的批要做；整章重来要换、还没有新结果的批也要做', () => {
    expect(pendingBatches(chapter([0]))).toEqual([1, 2])
    expect(pendingBatches(chapter([0, 1, 2], { batches: [0, 1], done: [1] }))).toEqual([0])
    expect(batchNeedsWork(chapter([0, 1, 2], { batches: [0, 1], done: [1] }), 1)).toBe(false)
    expect(batchNeedsWork(chapter([0, 2], { batches: [0], done: [] }), 1)).toBe(true)
  })

  it('要换的批都有新结果了，才能换上', () => {
    expect(redoReady(chapter([0, 1, 2]))).toBe(false)
    expect(redoReady(chapter([0, 1, 2], { batches: [0, 1], done: [1] }))).toBe(false)
    expect(redoReady(chapter([0, 1, 2], { batches: [0, 1], done: [1, 0] }))).toBe(true)
  })
})

describe('commitBatch', () => {
  it('存 AI 的结果：新人物、消息和进度', async () => {
    const { db, bookId, chapterId, narratorId } = await setup()
    const result: BatchResult = {
      kind: 'ai',
      output: {
        newCharacters: [{ id: 'p1', name: '林晚', aliases: ['晚晚'], isNarrator: false }],
        characterUpdates: [],
        messages: [say('第一句', narratorId), say('第二句', 'p1', 'dialogue')],
      },
    }
    expect(await commitBatch(db, chapterId, 0, result)).toBe(true)
    expect((await messagesOf(db, chapterId)).map((m) => [m.seq, m.sub, m.kind, m.text, m.speakerId, m.bookId])).toEqual([
      [0, 0, 'narration', '第一句', narratorId, bookId],
      [1, 0, 'dialogue', '第二句', 'p1', bookId],
    ])
    expect(await db.characters.get('p1')).toEqual({
      id: 'p1', bookId, name: '林晚', aliases: ['晚晚'], colorIndex: 0, isNarrator: false, seen: false,
    })
    expect(await db.chapters.get(chapterId)).toMatchObject({ doneBatches: [0], status: 'pending', rawFallback: false })
  })

  it('用称呼当名字的新人物，记下这个称呼', async () => {
    const { db, bookId, chapterId, narratorId } = await setup()
    const result: BatchResult = {
      kind: 'ai',
      output: {
        newCharacters: [{ id: 'p1', name: '少年', aliases: [], isNarrator: false, titleName: '少年' }],
        characterUpdates: [],
        messages: [say('走吧。', 'p1', 'dialogue'), say('后', narratorId)],
      },
    }
    await commitBatch(db, chapterId, 0, result)
    expect(await db.characters.get('p1')).toEqual({
      id: 'p1', bookId, name: '少年', aliases: [], colorIndex: 0, isNarrator: false, seen: false, titleName: '少年',
    })
  })

  it('后面的批可以先存；每批都好了章节才算 done；按原文发的记下来', async () => {
    const { db, chapterId, narratorId } = await setup()
    await commitBatch(db, chapterId, 1, { kind: 'fallback', messages: [say('后', narratorId)] })
    const half = (await db.chapters.get(chapterId))!
    expect(half).toMatchObject({ doneBatches: [1], status: 'pending', rawFallback: true })
    expect(readyBatchCount(half)).toBe(0)

    await commitBatch(db, chapterId, 0, { kind: 'ai', output: { newCharacters: [], characterUpdates: [], messages: [say('前', narratorId)] } })
    expect(await db.chapters.get(chapterId)).toMatchObject({ doneBatches: [0, 1], status: 'done', rawFallback: true })
    expect((await messagesOf(db, chapterId)).map((m) => [m.seq, m.text])).toEqual([
      [0, '前'],
      [10000, '后'],
    ])
  })

  it('同一批不存两次；章节删了也不存', async () => {
    const { db, chapterId, narratorId } = await setup()
    const result: BatchResult = { kind: 'fallback', messages: [say('甲', narratorId)] }
    expect(await commitBatch(db, chapterId, 0, result)).toBe(true)
    expect(await commitBatch(db, chapterId, 0, result)).toBe(false)
    expect(await commitBatch(db, '没有这章', 0, result)).toBe(false)
    expect(await db.messages.count()).toBe(1)
  })

  it('整章重来要换的批：新结果存在章节的 redo 上，不动消息；按原文发的存成 null；人物照常存', async () => {
    const { db, bookId, chapterId, narratorId } = await setup()
    await commitBatch(db, chapterId, 0, { kind: 'fallback', messages: [say('旧前', narratorId)] })
    await commitBatch(db, chapterId, 1, { kind: 'fallback', messages: [say('旧后', narratorId)] })
    await db.chapters.update(chapterId, { redo: { batches: [0, 1], results: [] }, failReason: 'network' })

    const fresh: BatchResult = {
      kind: 'ai',
      output: { newCharacters: [{ id: 'p1', name: '林晚', aliases: [], isNarrator: false }], characterUpdates: [], messages: [say('新前', 'p1', 'dialogue')] },
    }
    expect(await commitBatch(db, chapterId, 0, fresh)).toBe(true)
    expect(await commitBatch(db, chapterId, 0, fresh)).toBe(false) // 已经有新结果了
    expect(await commitBatch(db, chapterId, 1, { kind: 'fallback', messages: [say('原文', narratorId)] })).toBe(true)

    expect((await messagesOf(db, chapterId)).map((m) => m.text)).toEqual(['旧前', '旧后'])
    const chapter = (await db.chapters.get(chapterId))!
    expect(chapter.redo).toEqual({
      batches: [0, 1],
      results: [
        { batch: 0, messages: [say('新前', 'p1', 'dialogue')] },
        { batch: 1, messages: null },
      ],
    })
    expect(chapter).toMatchObject({ doneBatches: [0, 1], status: 'done', rawFallback: true })
    expect(chapter.failReason).toBeUndefined()
    expect((await loadCharacters(db, bookId)).map((c) => c.name)).toEqual(['小助手', '林晚'])
  })

  it('新人物的颜色接着往下排，改的名字和新别名存进去，清掉上次的失败原因', async () => {
    const { db, bookId, chapterId } = await setup()
    await db.chapters.update(chapterId, { failReason: 'network' })
    await commitBatch(db, chapterId, 0, {
      kind: 'ai',
      output: { newCharacters: [{ id: 'p1', name: '主角', aliases: [], isNarrator: false }], characterUpdates: [], messages: [] },
    })
    await commitBatch(db, chapterId, 1, {
      kind: 'ai',
      output: {
        newCharacters: [{ id: 'p2', name: '陈默', aliases: [], isNarrator: false }],
        characterUpdates: [{ id: 'p1', name: '林晚', aliases: ['主角', '晚晚'] }],
        messages: [],
      },
    })
    expect((await loadCharacters(db, bookId)).map((c) => [c.name, c.colorIndex, c.aliases])).toEqual([
      ['小助手', 0, []],
      ['林晚', 0, ['主角', '晚晚']],
      ['陈默', 1, []],
    ])
    expect((await db.chapters.get(chapterId))!.failReason).toBeUndefined()
  })
})
