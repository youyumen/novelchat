import { describe, expect, it } from 'vitest'
import { PROBE_MESSAGES, type AiSettings, type ChatMessage, type ChatResult } from '../../src/core/ai/chat'
import { SYSTEM_PROMPT } from '../../src/core/ai/prompt'
import { addCard, useCard } from '../../src/db/cards'
import { chaptersOf, listUsage, messagesOf } from '../../src/db/queries'
import { getSettings } from '../../src/db/settings'
import { deleteBook, importBook } from '../../src/engine/books'
import { commitBatch } from '../../src/engine/commit'
import { runBatch, type RunDeps } from '../../src/engine/runBatch'
import { epubOf, errReply, fakeImage, fileOf, freshDb, imageLine, okReply, plainReply, scripted, withKey } from './helpers'

const SHORT = '第一章\n林晚推开门。\n“走吧。”'

async function setup(text: string, ...replies: ((messages: ChatMessage[]) => ChatResult)[]) {
  const db = freshDb()
  await withKey(db)
  const bookId = await importBook(db, fileOf('书.txt', text), '群')
  const [chapter] = await chaptersOf(db, bookId)
  const ai = scripted(...replies)
  const deps: RunDeps = { db, chat: ai.chat, serialize: (task) => task() }
  return { db, chapterId: chapter!.id, deps, calls: ai.calls }
}

const bad = () => okReply('不是 JSON')
const kindsAndTexts = async (db: RunDeps['db'], chapterId: string) => (await messagesOf(db, chapterId)).map((m) => [m.kind, m.text])

describe('runBatch', () => {
  it('AI 的结果合格就存下来，记下用量', async () => {
    const { db, chapterId, deps, calls } = await setup(SHORT, (m) => okReply(plainReply(m, '林晚'), 30))
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(1)
    expect(calls[0]![0]).toEqual({ role: 'system', content: SYSTEM_PROMPT })
    expect(calls[0]![1]).toEqual({ role: 'user', content: '【人物表】\n（还没有）\n\n【原文】\n[1] 林晚推开门。\n\n[2] “走吧。”' })
    expect(await kindsAndTexts(db, chapterId)).toEqual([
      ['narration', '林晚推开门。'],
      ['dialogue', '走吧。'],
    ])
    expect((await getSettings(db)).usageTokens).toBe(30)
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: false })
  })

  it('每次 AI 回复记一行账：群名、章节、实际用的模型、用量（计划 7）', async () => {
    const reply = (m: ChatMessage[]): ChatResult => ({
      ok: true,
      content: plainReply(m, '林晚'),
      tokens: 120,
      usage: { hit: 64, miss: 36, output: 20, total: 120 },
      model: 'deepseek-flash-0101',
    })
    const { db, chapterId, deps } = await setup(SHORT, reply)
    await runBatch(deps, chapterId, 0)
    const [r, ...rest] = await listUsage(db)
    expect(rest).toEqual([])
    expect(r).toMatchObject({ chapterId, groupName: '群', model: 'deepseek-flash-0101', hit: 64, miss: 36, output: 20, total: 120 })
    expect(r!.bookId).toBe((await db.chapters.get(chapterId))!.bookId)
  })

  it('回复里没有用量明细和模型：总数照记，模型用设置里的', async () => {
    const { db, chapterId, deps } = await setup(SHORT, (m) => okReply(plainReply(m), 30))
    await runBatch(deps, chapterId, 0)
    expect(await listUsage(db)).toMatchObject([{ model: 'deepseek-flash', hit: 0, miss: 0, output: 0, total: 30 }])
  })

  it('用正在用的那张卡（计划 9）：地址、Key、模型都是它的，账单里的模型也是', async () => {
    const { db, chapterId } = await setup(SHORT)
    const kimi = { baseUrl: 'https://api.moonshot.cn/v1', apiKey: 'sk-kimi', model: 'kimi-k2' }
    await useCard(db, await addCard(db, kimi, 1))
    const used: AiSettings[] = []
    const chat = async (ai: AiSettings, m: ChatMessage[]): Promise<ChatResult> => (used.push(ai), okReply(plainReply(m), 30))
    expect(await runBatch({ db, chat, serialize: (task) => task() }, chapterId, 0)).toEqual({ type: 'done' })
    expect(used).toEqual([kimi])
    expect(await listUsage(db)).toMatchObject([{ model: 'kimi-k2', total: 30 }])
  })

  it('退出群聊（删书）以后账单还在', async () => {
    const { db, chapterId, deps } = await setup(SHORT, (m) => okReply(plainReply(m), 30))
    await runBatch(deps, chapterId, 0)
    await deleteBook(db, (await db.chapters.get(chapterId))!.bookId)
    expect(await listUsage(db)).toMatchObject([{ groupName: '群', total: 30 }])
  })

  it('第一次不合格，再问一次，告诉 AI 上次哪里不对', async () => {
    const { db, chapterId, deps, calls } = await setup(SHORT, bad, (m) => okReply(plainReply(m)))
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(2)
    expect(calls[0]![1]!.content).not.toContain('【上次的问题】')
    expect(calls[1]![1]!.content).toContain('【上次的问题】\n上一次的结果没通过程序检查：AI 返回的不是 JSON。')
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: false })
  })

  it('上次是被截断（不是没通过检查），重试时不写原因', async () => {
    const { chapterId, deps, calls } = await setup(SHORT, () => errReply('truncated'), (m) => okReply(plainReply(m)))
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls[1]![1]!.content).not.toContain('【上次的问题】')
  })

  it('两次都不合格，按原文发', async () => {
    const { db, chapterId, deps, calls } = await setup(SHORT, bad, bad)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(2)
    expect(await kindsAndTexts(db, chapterId)).toEqual([
      ['narration', '林晚推开门。'],
      ['narration', '“走吧。”'],
    ])
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: true })
  })

  it('回复两次都被截断，按原文发', async () => {
    const { db, chapterId, deps, calls } = await setup(SHORT, () => errReply('truncated'), () => errReply('truncated'))
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(2)
    expect(await db.chapters.get(chapterId)).toMatchObject({ rawFallback: true })
  })

  it('被拒、小请求能通：算这段内容不合格', async () => {
    const ok = () => okReply('好的')
    const rejected = () => errReply('rejected')
    const { db, chapterId, deps, calls } = await setup(SHORT, rejected, ok, rejected, ok)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(4)
    expect(calls[1]).toEqual(PROBE_MESSAGES)
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: true })
  })

  it('被拒、小请求也被拒：设置不对，停下', async () => {
    const rejected = () => errReply('rejected', 'Model Not Exist')
    const { db, chapterId, deps, calls } = await setup(SHORT, rejected, rejected)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'stopped', error: { kind: 'rejected', message: 'Model Not Exist' } })
    expect(calls).toHaveLength(2)
    expect(await db.messages.count()).toBe(0)
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'pending' })
  })

  it('连不上就返回 stopped，不按原文发', async () => {
    const { db, chapterId, deps, calls } = await setup(SHORT, () => errReply('network'))
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'stopped', error: { kind: 'network' } })
    expect(calls).toHaveLength(1)
    expect(await db.messages.count()).toBe(0)
  })

  it('一批超过 8000 字，不问 AI，按原文发', async () => {
    const long = '一二三四五六七八。'.repeat(1000)
    const { db, chapterId, deps, calls } = await setup(`第一章\n${long}`)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(0)
    const messages = await messagesOf(db, chapterId)
    expect(messages.length).toBeGreaterThan(1)
    expect(messages.map((m) => m.text).join('')).toBe(long)
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: true })
  })

  it('等回复的时候书被删了（解散群聊）：不报错，什么都不存', async () => {
    const replies: ((m: ChatMessage[]) => ChatResult)[] = [bad, (m) => okReply(plainReply(m, '林晚'))]
    for (const reply of replies) {
      const { db, chapterId, deps } = await setup(SHORT)
      const { bookId } = (await db.chapters.get(chapterId))!
      const chat: RunDeps['chat'] = async (_ai, messages) => {
        await deleteBook(db, bookId)
        return reply(messages)
      }
      expect(await runBatch({ ...deps, chat }, chapterId, 0)).toEqual({ type: 'done' })
      expect(await db.messages.count()).toBe(0)
      expect(await db.characters.count()).toBe(0)
    }
  })

  it('已经存好的批不再问 AI', async () => {
    const { db, chapterId, deps, calls } = await setup(SHORT)
    await commitBatch(db, chapterId, 0, { kind: 'fallback', messages: [] })
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(0)
  })

  describe('插图（计划 12）', () => {
    async function setupEpub(text: string, ...replies: ((messages: ChatMessage[]) => ChatResult)[]) {
      const db = freshDb()
      await withKey(db)
      const bookId = await importBook(db, fileOf('书.epub', ''), '群', { prepare: epubOf(text, [fakeImage(0), fakeImage(1)]) })
      const [chapter] = await chaptersOf(db, bookId)
      const ai = scripted(...replies)
      const deps: RunDeps = { db, chat: ai.chat, serialize: (task) => task() }
      const [narrator] = await db.characters.where('bookId').equals(bookId).toArray()
      return { db, chapterId: chapter!.id, deps, calls: ai.calls, narratorId: narrator!.id }
    }
    const shown = async (db: RunDeps['db'], chapterId: string) =>
      (await messagesOf(db, chapterId)).map((m) => (m.kind === 'image' ? ['image', m.imageNo, m.speakerId] : [m.kind, m.text]))

    it('插图不交给 AI；AI 的结果存好后，小助手按原文位置发图', async () => {
      const text = `林晚推开门。\n${imageLine(0)}\n“走吧。”\n${imageLine(1)}`
      const { db, chapterId, deps, calls, narratorId } = await setupEpub(text, (m) => okReply(plainReply(m, '林晚')))
      expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
      expect(calls[0]![1]!.content).toBe('【人物表】\n（还没有）\n\n【原文】\n[1] 林晚推开门。\n\n[3] “走吧。”')
      expect(await shown(db, chapterId)).toEqual([
        ['narration', '林晚推开门。'],
        ['image', 0, narratorId],
        ['dialogue', '走吧。'],
        ['image', 1, narratorId],
      ])
      expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: false })
    })

    it('一批只有插图：不问 AI，也不算按原文发', async () => {
      const { db, chapterId, deps, calls, narratorId } = await setupEpub(`${imageLine(0)}\n${imageLine(1)}`)
      expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
      expect(calls).toHaveLength(0)
      expect(await shown(db, chapterId)).toEqual([
        ['image', 0, narratorId],
        ['image', 1, narratorId],
      ])
      expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: false })
    })

    it('按原文发的时候插图也在原来的位置', async () => {
      const text = `${imageLine(0)}\n林晚推开门。\n“走吧。”`
      const { db, chapterId, deps, narratorId } = await setupEpub(text, bad, bad)
      expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
      expect(await shown(db, chapterId)).toEqual([
        ['image', 0, narratorId],
        ['narration', '林晚推开门。'],
        ['narration', '“走吧。”'],
      ])
      expect(await db.chapters.get(chapterId)).toMatchObject({ rawFallback: true })
    })
  })
})
