import { describe, expect, it } from 'vitest'
import type { MessageDraft } from '../../src/core/model'
import { chaptersOf, messagesOf } from '../../src/db/queries'
import { importBook } from '../../src/engine/books'
import { commitBatch, loadCharacters, readyBatchCount, type BatchResult } from '../../src/engine/commit'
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
