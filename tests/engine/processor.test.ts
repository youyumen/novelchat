import { describe, expect, it, vi } from 'vitest'
import { callChat, type AiSettings, type ChatMessage, type ChatResult, type Transport } from '../../src/core/ai/chat'
import { chaptersOf, messagesOf } from '../../src/db/queries'
import { importBook } from '../../src/engine/books'
import { commitBatch, loadCharacters } from '../../src/engine/commit'
import { Processor, RETRY_DELAYS_MS, type ProcessorEvent } from '../../src/engine/processor'
import { startRedo } from '../../src/engine/redo'
import { errReply, fileOf, freshDb, okReply, outputLines, plainReply, TWO_BATCH_TEXT, withKey } from './helpers'

type Handler = (messages: ChatMessage[]) => ChatResult | Promise<ChatResult>

/** 假 AI：每次回复前等 5 毫秒，记下同时最多有几个请求 */
function fakeAi(handler: Handler = (m) => okReply(plainReply(m))) {
  const calls: ChatMessage[][] = []
  const stats = { maxInFlight: 0 }
  let inFlight = 0
  const chat = async (_ai: AiSettings, messages: ChatMessage[]): Promise<ChatResult> => {
    calls.push(messages)
    stats.maxInFlight = Math.max(stats.maxInFlight, ++inFlight)
    try {
      await new Promise((resolve) => setTimeout(resolve, 5))
      return await handler(messages)
    } finally {
      inFlight--
    }
  }
  return { calls, stats, chat }
}

async function setup(text: string, handler?: Handler) {
  const db = freshDb()
  await withKey(db)
  const bookId = await importBook(db, fileOf('书.txt', text), '群')
  const ai = fakeAi(handler)
  const sleeps: number[] = []
  const processor = new Processor({
    db,
    chat: ai.chat,
    sleep: async (ms) => {
      sleeps.push(ms)
    },
  })
  return { db, bookId, processor, ai, sleeps }
}

const ONE = '第一章\n正文。'
/** 开头 + 13 章，每章一批（正文不能像标题） */
const MANY = ['序言。', ...Array.from({ length: 13 }, (_, i) => `第${i + 1}章\n正文${i + 1}。\n“走吧。”`)].join('\n')
const userText = (messages: ChatMessage[]) => messages.find((m) => m.role === 'user')?.content ?? ''

describe('Processor', () => {
  it('处理正在发的那一章和后面 10 章，开头和更后面的不动；同时最多 2 个请求', async () => {
    const { db, bookId, processor, ai } = await setup(MANY)
    const events: ProcessorEvent[] = []
    processor.onChange((e) => events.push(e))
    processor.setBook(bookId)
    await processor.whenIdle()
    expect((await chaptersOf(db, bookId)).map((c) => c.status)).toEqual(['pending', ...Array<string>(11).fill('done'), 'pending', 'pending'])
    expect(ai.calls).toHaveLength(11)
    expect(ai.stats.maxInFlight).toBe(2)
    expect(events.filter((e) => e.type === 'batch')).toHaveLength(11)
    expect(processor.error).toBeNull()
  })

  it('同一章的两批同时处理；后面的批先好，消息照样按顺序', async () => {
    const finished: number[] = []
    const { db, bookId, processor } = await setup(`第一章\n${TWO_BATCH_TEXT}`, async (m) => {
      const first = outputLines(m)[0]?.id === 1
      if (first) await new Promise((resolve) => setTimeout(resolve, 30))
      finished.push(first ? 0 : 1)
      return okReply(plainReply(m))
    })
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(finished).toEqual([1, 0])
    const [chapter] = await chaptersOf(db, bookId)
    expect(chapter).toMatchObject({ status: 'done', doneBatches: [0, 1] })
    expect([...new Set((await messagesOf(db, chapter!.id)).map((m) => m.unitIds[0]))]).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])
  })

  it('request 的章节先处理，好了才返回', async () => {
    const { db, bookId, processor, ai } = await setup(MANY)
    processor.setBook(bookId)
    const chapters = await chaptersOf(db, bookId)
    expect(await processor.request(chapters[13]!.id)).toEqual({ ok: true })
    expect(ai.calls.slice(0, 3).some((m) => userText(m).includes('正文13。'))).toBe(true)
    await processor.whenIdle()
    expect((await chaptersOf(db, bookId)).map((c) => c.status).slice(12)).toEqual(['pending', 'done'])
  })

  it('request 已经好了的章节马上返回，不用等正在跑的请求', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const { db, bookId, processor, ai } = await setup(MANY, async (m) => {
      await gate
      return okReply(plainReply(m))
    })
    const chapters = await chaptersOf(db, bookId)
    const [narrator] = await loadCharacters(db, bookId)
    await commitBatch(db, chapters[2]!.id, 0, { kind: 'fallback', messages: [{ unitIds: [1], kind: 'narration', text: '好了', speakerId: narrator!.id }] })
    processor.setBook(bookId)
    await vi.waitFor(() => expect(ai.calls).toHaveLength(2))
    expect(await processor.request(chapters[2]!.id)).toEqual({ ok: true })
    expect(ai.calls).toHaveLength(2)
    release()
    await processor.whenIdle()
  })

  it('换了一本书：旧书的请求不再重试，它的错误也不让队列停下', async () => {
    const db = freshDb()
    await withKey(db)
    const a = await importBook(db, fileOf('a.txt', ONE), '群')
    const b = await importBook(db, fileOf('b.txt', '第一章\n别的书。'), '群')
    const ai = fakeAi((m) => (userText(m).includes('正文。') ? errReply('network') : okReply(plainReply(m))))
    const processor: Processor = new Processor({ db, chat: ai.chat, sleep: async () => processor.setBook(b) })
    processor.setBook(a)
    await processor.whenIdle()
    expect(processor.error).toBeNull()
    expect(ai.calls.filter((m) => userText(m).includes('正文。'))).toHaveLength(1)
    expect((await chaptersOf(db, b))[0]).toMatchObject({ status: 'done' })
  })

  it('两批同时认出同一个新人物，只存一个', async () => {
    const { db, bookId, processor } = await setup(`第一章\n${TWO_BATCH_TEXT}`, (m) => okReply(plainReply(m, '林晚')))
    processor.setBook(bookId)
    await processor.whenIdle()
    expect((await loadCharacters(db, bookId)).map((c) => c.name)).toEqual(['小助手', '林晚'])
  })

  it('重新打开后接着做没做完的批', async () => {
    const { db, bookId, processor, ai } = await setup(`第一章\n${TWO_BATCH_TEXT}`)
    const [chapter] = await chaptersOf(db, bookId)
    const [narrator] = await loadCharacters(db, bookId)
    await commitBatch(db, chapter!.id, 0, { kind: 'fallback', messages: [{ unitIds: [1], kind: 'narration', text: '前', speakerId: narrator!.id }] })
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(ai.calls).toHaveLength(1)
    expect(userText(ai.calls[0]!)).toContain('【参考】')
    expect(await db.chapters.get(chapter!.id)).toMatchObject({ status: 'done', doneBatches: [0, 1] })
  })

  it('连不上：隔 2、8、30 秒重试，还不行就停下并记下原因', async () => {
    const { db, bookId, processor, ai, sleeps } = await setup(ONE, () => errReply('network'))
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(sleeps).toEqual(RETRY_DELAYS_MS)
    expect(ai.calls).toHaveLength(4)
    expect(processor.error).toEqual({ kind: 'network' })
    expect((await chaptersOf(db, bookId))[0]!.failReason).toBe('network')
  })

  it('Key 不对马上停下；resume 以后接着做', async () => {
    let mode: 'auth' | 'ok' = 'auth'
    const { db, bookId, processor, ai, sleeps } = await setup(ONE, (m) => (mode === 'auth' ? errReply('auth') : okReply(plainReply(m))))
    const events: ProcessorEvent[] = []
    processor.onChange((e) => events.push(e))
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(processor.error).toEqual({ kind: 'auth' })
    expect(sleeps).toEqual([])
    expect(ai.calls).toHaveLength(1)

    mode = 'ok'
    processor.resume()
    expect(processor.error).toBeNull()
    await processor.whenIdle()
    const [chapter] = await chaptersOf(db, bookId)
    expect(chapter).toMatchObject({ status: 'done' })
    expect(chapter!.failReason).toBeUndefined()
    expect(events.filter((e) => e.type === 'status')).toHaveLength(2)
  })

  it('没填 Key：不发请求就停下；这时 request 返回原因', async () => {
    const db = freshDb()
    const bookId = await importBook(db, fileOf('书.txt', ONE), '群')
    let sent = 0
    const transport: Transport = async () => {
      sent++
      return { status: 200, text: '' }
    }
    const processor = new Processor({ db, chat: (ai, m) => callChat(ai, m, transport), sleep: async () => {} })
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(processor.error).toEqual({ kind: 'noKey' })
    const [chapter] = await chaptersOf(db, bookId)
    expect(chapter!.failReason).toBe('noKey')
    expect(await processor.request(chapter!.id)).toEqual({ ok: false, error: { kind: 'noKey' } })
    expect(sent).toBe(0)
  })

  it('程序自己出错也停下，不会一直重试', async () => {
    const { bookId, processor, ai } = await setup(ONE, () => {
      throw new Error('坏了')
    })
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(processor.error).toMatchObject({ kind: 'internal' })
    expect(ai.calls).toHaveLength(1)
  })

  it('退避等待的时候 resume()：马上重试，不用等完', async () => {
    let failing = true
    const db = freshDb()
    await withKey(db)
    const bookId = await importBook(db, fileOf('书.txt', ONE), '群')
    const ai = fakeAi((m) => (failing ? errReply('network') : okReply(plainReply(m))))
    const sleeps: number[] = []
    const processor = new Processor({
      db,
      chat: ai.chat,
      sleep: (ms) => {
        sleeps.push(ms)
        return new Promise(() => {}) // 永远等不完，只能被 resume() 叫醒
      },
    })
    processor.setBook(bookId)
    await vi.waitFor(() => expect(sleeps).toEqual([2000]))
    failing = false
    processor.resume()
    await processor.whenIdle()
    expect(ai.calls).toHaveLength(2)
    expect((await chaptersOf(db, bookId))[0]).toMatchObject({ status: 'done' })
  })

  it('停下以后 refresh()：原因还在，也不重试', async () => {
    const { db, bookId, processor, ai } = await setup(ONE, () => errReply('auth'))
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(ai.calls).toHaveLength(1)

    processor.refresh((await chaptersOf(db, bookId))[0]!.id)
    await processor.whenIdle()
    expect(processor.error).toEqual({ kind: 'auth' })
    expect(ai.calls).toHaveLength(1)
  })

  it('退避等待的时候 refresh()：不叫醒，不重试；resume() 才会', async () => {
    let failing = true
    const db = freshDb()
    await withKey(db)
    const bookId = await importBook(db, fileOf('书.txt', ONE), '群')
    const ai = fakeAi((m) => (failing ? errReply('network') : okReply(plainReply(m))))
    const sleeps: number[] = []
    const processor = new Processor({
      db,
      chat: ai.chat,
      sleep: (ms) => {
        sleeps.push(ms)
        return new Promise(() => {}) // 永远等不完，只能被 resume() 叫醒
      },
    })
    processor.setBook(bookId)
    await vi.waitFor(() => expect(sleeps).toEqual([2000]))
    processor.refresh((await chaptersOf(db, bookId))[0]!.id)
    await new Promise((resolve) => setTimeout(resolve, 30))
    expect(ai.calls).toHaveLength(1)

    failing = false
    processor.resume()
    await processor.whenIdle()
    expect(ai.calls).toHaveLength(2)
  })

  it('没停下的时候 refresh()：按新的正在发的那一章接着预处理', async () => {
    const { db, bookId, processor } = await setup(MANY)
    processor.setBook(bookId)
    await processor.whenIdle()
    const chapters = await chaptersOf(db, bookId)
    expect(chapters[12]!.status).toBe('pending')

    await db.books.update(bookId, { activeChapterId: chapters[12]!.id })
    processor.refresh(chapters[12]!.id)
    await processor.whenIdle()
    expect((await chaptersOf(db, bookId)).map((c) => c.status).slice(12)).toEqual(['done', 'done'])
  })

  it('范围按读到的章节算：读到的那一章和后面 10 章，加上正在发的那一章（跑在前面也处理）', async () => {
    const { db, bookId, processor } = await setup(MANY)
    const chapters = await chaptersOf(db, bookId)
    await db.books.update(bookId, { readPosition: { chapterId: chapters[1]!.id, unitId: 0 }, activeChapterId: chapters[13]!.id })
    processor.setBook(bookId)
    await processor.whenIdle()
    expect((await chaptersOf(db, bookId)).map((c) => c.status)).toEqual([
      'pending',
      ...Array<string>(11).fill('done'),
      'pending',
      'done',
    ])
  })

  it('nudge()：读到的章节往后挪了，接着处理新的范围', async () => {
    const { db, bookId, processor } = await setup(MANY)
    const chapters = await chaptersOf(db, bookId)
    await db.books.update(bookId, { readPosition: { chapterId: chapters[1]!.id, unitId: 0 } })
    processor.setBook(bookId)
    await processor.whenIdle()
    expect((await chaptersOf(db, bookId)).map((c) => c.status).slice(12)).toEqual(['pending', 'pending'])

    await db.books.update(bookId, { readPosition: { chapterId: chapters[3]!.id, unitId: 0 } })
    processor.nudge()
    await processor.whenIdle()
    expect((await chaptersOf(db, bookId)).map((c) => c.status).slice(12)).toEqual(['done', 'done'])
  })

  it('停下以后 nudge()：不重试', async () => {
    const { db, bookId, processor, ai } = await setup(MANY, () => errReply('auth'))
    processor.setBook(bookId)
    await processor.whenIdle()
    const calls = ai.calls.length
    const chapters = await chaptersOf(db, bookId)
    await db.books.update(bookId, { readPosition: { chapterId: chapters[3]!.id, unitId: 0 } })
    processor.nudge()
    await processor.whenIdle()
    expect(processor.error?.kind).toBe('auth')
    expect(ai.calls).toHaveLength(calls)
  })

  it('refresh 换了章：之前 request 的别的章节不再优先，它的 request 返回"取消"', async () => {
    const { db, bookId, processor, ai } = await setup(MANY)
    const chapters = await chaptersOf(db, bookId)
    await db.books.update(bookId, { activeChapterId: chapters[2]!.id })
    processor.setBook(bookId)
    const asked = processor.request(chapters[13]!.id) // 先要最后一章，不在正在发的这一章 + 后面 10 章里
    processor.refresh(chapters[2]!.id) // 马上换章了
    expect(await asked).toEqual({ ok: false, error: { kind: 'cancelled', message: '换了一章' } })
    await processor.whenIdle()
    expect(ai.calls.some((m) => userText(m).includes('正文13。'))).toBe(false)
    expect((await chaptersOf(db, bookId))[13]!.status).toBe('pending')
    expect((await chaptersOf(db, bookId)).map((c) => c.status).slice(2, 13)).toEqual(Array<string>(11).fill('done'))
  })

  it('换书会叫醒旧书的退避等待，不再占着名额', async () => {
    const db = freshDb()
    await withKey(db)
    const bookId = await importBook(db, fileOf('书.txt', ONE), '群')
    const ai = fakeAi(() => errReply('network'))
    const sleeps: number[] = []
    const processor = new Processor({
      db,
      chat: ai.chat,
      sleep: (ms) => {
        sleeps.push(ms)
        return new Promise(() => {}) // 永远等不完
      },
    })
    processor.setBook(bookId)
    await vi.waitFor(() => expect(sleeps).toEqual([2000]))
    processor.setBook(null)
    await processor.whenIdle()
    expect(ai.calls).toHaveLength(1)
  })

  it('sleep 失败了也接着重试，不卡住', async () => {
    let failing = true
    const db = freshDb()
    await withKey(db)
    const bookId = await importBook(db, fileOf('书.txt', ONE), '群')
    const ai = fakeAi((m) => {
      const reply = failing ? errReply('network') : okReply(plainReply(m))
      failing = false
      return reply
    })
    const processor = new Processor({ db, chat: ai.chat, sleep: () => Promise.reject(new Error('定时器坏了')) })
    processor.setBook(bookId)
    await processor.whenIdle()
    expect(ai.calls).toHaveLength(2)
    expect((await chaptersOf(db, bookId))[0]).toMatchObject({ status: 'done' })
  })

  it('redo：整章重来的章节排在前面先做，只做要换、还没有新结果的批，新结果存在 redo 上；做完了返回（需求 AI-08）', async () => {
    const { db, bookId, processor, ai } = await setup(MANY)
    processor.setBook(bookId)
    await processor.whenIdle()
    const chapters = await chaptersOf(db, bookId)
    const id = chapters[1]!.id
    const before = (await messagesOf(db, id)).map((m) => m.text)
    await startRedo(db, id, [0])
    const calls = ai.calls.length
    expect(await processor.redo(id)).toEqual({ ok: true })
    expect(ai.calls).toHaveLength(calls + 1)
    expect(userText(ai.calls[calls]!)).toContain('正文1。')
    expect((await messagesOf(db, id)).map((m) => m.text)).toEqual(before) // 消息先不动，等 Reader 换上
    expect((await db.chapters.get(id))!.redo!.results.map((r) => r.batch)).toEqual([0])
    expect(await processor.redo(id)).toEqual({ ok: true }) // 没有要做的了，马上返回
    expect(ai.calls).toHaveLength(calls + 1)
  })

  it('redo 的章节换章不取消；换书取消', async () => {
    const { db, bookId, processor, ai } = await setup(MANY)
    const chapters = await chaptersOf(db, bookId)
    const last = chapters[13]!.id
    await commitBatch(db, last, 0, { kind: 'fallback', messages: [] })
    await startRedo(db, last, [0])
    processor.setBook(bookId)
    const asked = processor.redo(last)
    processor.refresh(chapters[2]!.id)
    expect(await asked).toEqual({ ok: true })
    expect(ai.calls.some((m) => userText(m).includes('正文13。'))).toBe(true)

    await startRedo(db, last, [0])
    const waiting = processor.redo(last)
    processor.setBook(null)
    expect(await waiting).toEqual({ ok: false, error: { kind: 'cancelled', message: '换了一本书' } })
    await processor.whenIdle()
    expect(await processor.redo(last)).toEqual({ ok: false, error: { kind: 'cancelled', message: '没有打开的书' } })
  })

  it('request 被取消（没有打开的书、找不到章节、换了一本书）时返回 cancelled', async () => {
    let release = () => {}
    const gate = new Promise<void>((resolve) => {
      release = resolve
    })
    const { db, bookId, processor } = await setup(ONE, async (m) => {
      await gate
      return okReply(plainReply(m))
    })
    expect(await processor.request('x')).toEqual({ ok: false, error: { kind: 'cancelled', message: '没有打开的书' } })
    processor.setBook(bookId)
    expect(await processor.request('不存在')).toEqual({ ok: false, error: { kind: 'cancelled', message: '找不到这一章' } })
    const waiting = processor.request((await chaptersOf(db, bookId))[0]!.id)
    processor.setBook(null)
    expect(await waiting).toEqual({ ok: false, error: { kind: 'cancelled', message: '换了一本书' } })
    expect(processor.error).toBeNull()
    release()
    await processor.whenIdle()
  })
})
