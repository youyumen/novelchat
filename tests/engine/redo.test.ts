import { describe, expect, it } from 'vitest'
import type { MessageDraft } from '../../src/core/model'
import { chaptersOf, messagesOf } from '../../src/db/queries'
import type { MessageRow } from '../../src/db/schema'
import { importBook } from '../../src/engine/books'
import { commitBatch, loadCharacters, SEQ_STRIDE } from '../../src/engine/commit'
import { applyRedo, planRedo, resetBatches, sentBatches, startRedo } from '../../src/engine/redo'
import { fileOf, freshDb, TWO_BATCH_TEXT } from './helpers'

const chapter = { id: 'c1', bookId: 'b1' }

/** AI 的消息：第 batch 批第 i 条，来自原文小块 units */
function ai(id: number, batch: number, i: number, units: number[], text = `旧${id}`, extra: Partial<MessageRow> = {}): MessageRow {
  return { id, bookId: 'b1', chapterId: 'c1', seq: batch * SEQ_STRIDE + i, sub: 0, unitIds: units, kind: 'narration', text, speakerId: 'n', ...extra }
}

/** 你的消息：接在 seq 那条后面，第 sub 条 */
function you(id: number, seq: number, sub: number, text = `我${id}`): MessageRow {
  return { id, bookId: 'b1', chapterId: 'c1', seq, sub, unitIds: [], kind: 'mine', text, speakerId: null }
}

const draft = (units: number[], text: string): MessageDraft => ({ unitIds: units, kind: 'narration', text, speakerId: 'n' })

describe('sentBatches', () => {
  it('已经发出的 AI 消息在哪几批；你的消息不算', () => {
    const messages = [you(9, -1, 1), ai(1, 0, 0, [1]), ai(2, 1, 0, [5]), ai(3, 1, 1, [6]), ai(4, 2, 0, [9])]
    expect([...sentBatches(messages, 3)]).toEqual([0, 1])
    expect([...sentBatches(messages, 1)]).toEqual([])
  })
})

describe('planRedo', () => {
  it('换掉一批：旧的删掉、新的照常编号；你的消息接到盖住原来那处的新消息后面；发到原来的地方', () => {
    // 发出了：旧1、旧2、我9；旧3 还没发
    const messages = [ai(1, 0, 0, [1]), ai(2, 0, 1, [2]), you(9, 1, 1), ai(3, 0, 2, [3])]
    const plan = planRedo(chapter, messages, 3, [{ batch: 0, messages: [draft([1, 2], '新一'), draft([3], '新二')] }])
    expect(plan.remove).toEqual([1, 2, 3])
    expect(plan.add.map((m) => [m.seq, m.sub, m.text, m.chapterId, m.bookId])).toEqual([
      [0, 0, '新一', 'c1', 'b1'],
      [1, 0, '新二', 'c1', 'b1'],
    ])
    expect(plan.move).toEqual([{ id: 9, seq: 0, sub: 1 }])
    expect(plan.sentCount).toBe(2) // 新一、我9
  })

  it('跨过原来发到的那处的新消息也算发出', () => {
    const messages = [ai(1, 0, 0, [1]), ai(2, 0, 1, [2]), ai(3, 0, 2, [3])]
    const plan = planRedo(chapter, messages, 2, [{ batch: 0, messages: [draft([1], '新一'), draft([2, 3], '新二')] }])
    expect(plan.sentCount).toBe(2)
  })

  it('新结果是 null 的批留旧的；只换有新结果的批', () => {
    const messages = [ai(1, 0, 0, [1]), ai(2, 1, 0, [5]), you(9, SEQ_STRIDE, 1), ai(3, 1, 1, [6])]
    const plan = planRedo(chapter, messages, 3, [
      { batch: 0, messages: [draft([1], '新一')] },
      { batch: 1, messages: null },
    ])
    expect(plan.remove).toEqual([1])
    expect(plan.add.map((m) => m.text)).toEqual(['新一'])
    expect(plan.move).toEqual([])
    expect(plan.sentCount).toBe(3) // 新一、旧2、我9
  })

  it('这一章最前面的你的消息（书签）不动；同一处的几条保持先后；两处挪到同一条后面时按原来的先后排', () => {
    const messages = [you(7, -1, 1), ai(1, 0, 0, [1]), you(8, 0, 1), you(9, 0, 2), ai(2, 0, 1, [2]), you(10, 1, 1)]
    const plan = planRedo(chapter, messages, 6, [{ batch: 0, messages: [draft([1, 2], '新一')] }])
    expect(plan.move).toEqual([
      { id: 10, seq: 0, sub: 3 }, // 我8、我9 还是 sub 1、2，不用挪
    ])
    expect(plan.sentCount).toBe(5) // 我7、新一、我8、我9、我10
  })

  it('原来那处的小块比新消息都早：放在这一章最前面', () => {
    const messages = [ai(1, 0, 0, [1]), you(9, 0, 1), ai(2, 0, 1, [2])]
    const plan = planRedo(chapter, messages, 2, [{ batch: 0, messages: [draft([2], '新一')] }])
    expect(plan.move).toEqual([{ id: 9, seq: -1, sub: 1 }])
    expect(plan.sentCount).toBe(1) // 只有我9：新一从小块 2 开始，原来只发到小块 1
  })

  it('原来那条消息没有小块：往前找最近有小块的', () => {
    const messages = [ai(1, 0, 0, [1]), ai(2, 0, 1, []), you(9, 1, 1), ai(3, 0, 2, [3])]
    const plan = planRedo(chapter, messages, 3, [{ batch: 0, messages: [draft([1], '新一'), draft([3], '新二')] }])
    expect(plan.move).toEqual([{ id: 9, seq: 0, sub: 1 }])
  })

  it('换场景的行：小块一样的新消息带上旧的发出时间', () => {
    const messages = [ai(1, 0, 0, [1], '★　★　★', { sentAt: 123 }), ai(2, 0, 1, [2])]
    const plan = planRedo(chapter, messages, 2, [{ batch: 0, messages: [draft([1], '★　★　★'), draft([2], '新二')] }])
    expect(plan.add[0]!.sentAt).toBe(123)
    expect(plan.add[1]!.sentAt).toBeUndefined()
  })

  it('一条 AI 消息都没发出（只有书签）：新消息都不算发出', () => {
    const messages = [you(9, -1, 1), ai(1, 0, 0, [1])]
    const plan = planRedo(chapter, messages, 1, [{ batch: 0, messages: [draft([1], '新一')] }])
    expect(plan.sentCount).toBe(1)
  })
})

describe('存进数据库', () => {
  async function setupDb() {
    const db = freshDb()
    const bookId = await importBook(db, fileOf('书.txt', `第一章\n${TWO_BATCH_TEXT}`), '群')
    const [chapter] = await chaptersOf(db, bookId)
    const [narrator] = await loadCharacters(db, bookId)
    const id = chapter!.id
    const line = (units: number[], text: string): MessageDraft => ({ unitIds: units, kind: 'narration', text, speakerId: narrator!.id })
    const fill = (batch: number, lines: MessageDraft[], kind: 'ai' | 'fallback' = 'ai') =>
      commitBatch(db, id, batch, kind === 'ai' ? { kind, output: { messages: lines, newCharacters: [], characterUpdates: [] } } : { kind, messages: lines })
    const texts = async () => (await messagesOf(db, id)).map((m) => `${m.seq}.${m.sub} ${m.text}`)
    return { db, id, line, fill, texts }
  }

  it('resetBatches：删掉这几批的 AI 消息，改回没做；你的消息不动；返回重做了几批', async () => {
    const { db, id, line, fill, texts } = await setupDb()
    await fill(0, [line([1], '甲')])
    await fill(1, [line([5], '乙')])
    await db.messages.add({ bookId: 'x', chapterId: id, seq: 0, sub: 1, unitIds: [], kind: 'mine', text: '我', speakerId: null })
    expect(await resetBatches(db, id, [1])).toBe(1)
    expect(await texts()).toEqual(['0.0 甲', '0.1 我'])
    expect(await db.chapters.get(id)).toMatchObject({ doneBatches: [0], status: 'pending' })
    expect(await resetBatches(db, id, [1])).toBe(0) // 已经没存了
  })

  it('resetBatches：整章都重做时 rawFallback 清掉，只重做一部分时留着', async () => {
    const { db, id, line, fill } = await setupDb()
    await fill(0, [line([1], '甲')], 'fallback')
    await fill(1, [line([5], '乙')])
    await resetBatches(db, id, [1])
    expect((await db.chapters.get(id))!.rawFallback).toBe(true)
    await resetBatches(db, id, [0])
    expect(await db.chapters.get(id)).toMatchObject({ rawFallback: false, doneBatches: [] })
  })

  it('startRedo、applyRedo：新结果都好了才换上，你的消息放回原处，改发出的条数，清掉 redo', async () => {
    const { db, id, line, fill, texts } = await setupDb()
    await fill(0, [line([1], '甲'), line([2], '乙')])
    await fill(1, [line([5], '丙')])
    await db.messages.add({ bookId: 'x', chapterId: id, seq: 1, sub: 1, unitIds: [], kind: 'mine', text: '我', speakerId: null })
    await db.chapters.update(id, { sentCount: 3 }) // 甲、乙、我
    await startRedo(db, id, [0])
    expect(await applyRedo(db, id)).toBe(false) // 还没好
    await fill(0, [line([1, 2], '新甲乙')])
    expect(await applyRedo(db, id)).toBe(true)
    expect(await texts()).toEqual(['0.0 新甲乙', '0.1 我', '10000.0 丙'])
    const chapter = (await db.chapters.get(id))!
    expect(chapter.sentCount).toBe(2)
    expect(chapter.redo).toBeUndefined()
    expect(await applyRedo(db, id)).toBe(false) // 已经换过了
  })

  it('startRedo 没有要换的批：清掉 redo', async () => {
    const { db, id } = await setupDb()
    await startRedo(db, id, [0])
    expect((await db.chapters.get(id))!.redo).toEqual({ batches: [0], results: [] })
    await startRedo(db, id, [])
    expect((await db.chapters.get(id))!.redo).toBeUndefined()
  })
})
