import { describe, expect, it } from 'vitest'
import { PROBE_MESSAGES, type AiSettings, type ChatMessage, type ChatResult } from '../../src/core/ai/chat'
import { SYSTEM_PROMPT } from '../../src/core/ai/prompt'
import { addCard, useCard } from '../../src/db/cards'
import { chaptersOf, listUsage, messagesOf } from '../../src/db/queries'
import { getSettings } from '../../src/db/settings'
import { deleteBook, importBook } from '../../src/engine/books'
import { commitBatch } from '../../src/engine/commit'
import { runBatch, type RunDeps } from '../../src/engine/runBatch'
import { epubOf, errReply, fakeImage, fileOf, freshDb, imageLine, okReply, outputLines, plainReply, scripted, withKey } from './helpers'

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
    expect(calls[0]![1]).toEqual({ role: 'user', content: '【章节】\n第一章\n\n【人物表】\n（还没有）\n\n【原文】\n[1] 林晚推开门。\n\n[2] “走吧。”' })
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
    const { db, chapterId, deps, calls } = await setup(SHORT, rejected, ok)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(2) // 原样再问还是会被拒，不再问
    expect(calls[1]).toEqual(PROBE_MESSAGES)
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: true })
  })

  it('错一条只改那一条，别的照用，不再问一次', async () => {
    const reply = (m: ChatMessage[]) =>
      okReply(plainReply(m, '林晚').replace('{"u":[1],"k":"n"}', '{"u":[1],"k":"m","s":"林晚","t":"关上门。"}'))
    const { db, chapterId, deps, calls } = await setup(SHORT, reply)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls).toHaveLength(1)
    expect(await kindsAndTexts(db, chapterId)).toEqual([
      ['action', '推开门。'],
      ['dialogue', '走吧。'],
    ])
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: false })
  })

  describe('一批用不了，对半拆开再问', () => {
    /** 20 段对白，每段 51 字；第 3 段有"违禁" */
    const LONG = `第一章\n${Array.from({ length: 20 }, (_, i) => `“${i === 2 ? '违禁' : '普通'}${'字'.repeat(47)}。”`).join('\n')}`

    it('内容被拒：只有被拒的那一小段是小助手发的；小请求只试一次；两半的人物合在一起', async () => {
      const { db, chapterId, deps } = await setup(LONG)
      const seen: number[] = []
      const chat: RunDeps['chat'] = async (_ai, messages) => {
        const text = messages.map((m) => m.content).join('')
        if (messages.length === 1) return seen.push(0), okReply('好的')
        seen.push(outputLines(messages).length)
        return text.includes('违禁') ? errReply('rejected') : okReply(plainReply(messages, '林晚'))
      }
      expect(await runBatch({ ...deps, chat }, chapterId, 0)).toEqual({ type: 'done' })
      expect(seen).toEqual([20, 0, 10, 5, 5, 5, 10]) // 后 5 段的参考里有被拒的那段，去掉参考再问一次
      const messages = await messagesOf(db, chapterId)
      expect(messages).toHaveLength(20)
      expect(messages.map((m) => m.kind)).toEqual([...Array(5).fill('narration'), ...Array(15).fill('dialogue')])
      expect(new Set(messages.slice(5).map((m) => m.speakerId)).size).toBe(1)
      expect(await db.characters.count()).toBe(2) // 小助手、林晚
      expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: false })
    })

    it('拆开问的时候书被删了：不再问，什么都不存', async () => {
      const { db, chapterId, deps } = await setup(LONG)
      const { bookId } = (await db.chapters.get(chapterId))!
      let calls = 0
      const chat: RunDeps['chat'] = async (_ai, messages) => {
        if (++calls === 1) return errReply('truncated')
        await deleteBook(db, bookId)
        return okReply(plainReply(messages, '林晚'))
      }
      expect(await runBatch({ ...deps, chat }, chapterId, 0)).toEqual({ type: 'done' })
      expect(calls).toBe(2)
      expect(await db.messages.count()).toBe(0)
      expect(await db.characters.count()).toBe(0)
    })

    it('拆开以后连不上：整批停下，什么都不存', async () => {
      const { db, chapterId, deps } = await setup(LONG, () => errReply('truncated'), (m) => okReply(plainReply(m, '林晚')), () => errReply('network'))
      expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'stopped', error: { kind: 'network' } })
      expect(await db.messages.count()).toBe(0)
      expect(await db.characters.count()).toBe(1)
    })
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

  it('整章只有一段、超过 8000 字：对半拆开问 AI，不按原文发', async () => {
    const long = '一二三四五六七八。'.repeat(1000)
    const reply = (m: ChatMessage[]) =>
      okReply(JSON.stringify({ characters: [{ name: '林晚', aliases: [] }], messages: outputLines(m).map(({ id }) => ({ u: [id], k: 'm', s: '林晚' })) }))
    const { db, chapterId, deps, calls } = await setup(`第一章\n${long}`, reply, reply)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(calls.map((c) => outputLines(c).length)).toEqual([500, 500])
    const messages = await messagesOf(db, chapterId)
    expect(messages.map((m) => m.text).join('')).toBe(long)
    expect(messages.every((m) => m.kind === 'action' && m.text.length <= 80)).toBe(true)
    expect(await db.chapters.get(chapterId)).toMatchObject({ status: 'done', rawFallback: false })
  })

  it('一段里好几句：一句一句交给 AI，存下的消息记原文小块的编号', async () => {
    const reply = () =>
      okReply(
        JSON.stringify({
          characters: [{ name: '林晚', aliases: [] }, { name: '陈默', aliases: [] }],
          messages: [
            { u: [1], k: 'n' },
            { u: [2], k: 'm', s: '林晚' },
            { u: [3], k: 'm', s: '陈默' },
            { u: [4], k: 'd', s: '陈默' },
            { u: [5], k: 'm', s: '陈默' },
          ],
        }),
      )
    const { db, chapterId, deps, calls } = await setup('第一章\n天黑了。林晚收起伞。陈默推开门。“进来吧。”他招招手。', reply)
    expect(await runBatch(deps, chapterId, 0)).toEqual({ type: 'done' })
    expect(outputLines(calls[0]!).map((l) => l.text)).toEqual(['天黑了。', '林晚收起伞。', '陈默推开门。', '“进来吧。”', '他招招手。'])
    const messages = await messagesOf(db, chapterId)
    expect(messages.map((m) => [m.kind, m.text, m.action, m.unitIds])).toEqual([
      ['narration', '天黑了。', undefined, [1]],
      ['action', '收起伞。', undefined, [1]],
      ['action', '推开门。', undefined, [1]],
      ['dialogue', '进来吧。', '招招手。', [2, 3]],
    ])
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
      expect(calls[0]![1]!.content).toBe('【章节】\n第一章\n\n【人物表】\n（还没有）\n\n【原文】\n[1] 林晚推开门。\n\n[2] “走吧。”')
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
