import { lengthOf, MAX_AI_BATCH_CHARS, splitBatches, unitsOfBatch } from '../core/ai/batches'
import { PROBE_MESSAGES, type AiError, type AiSettings, type ChatMessage, type ChatResult } from '../core/ai/chat'
import { buildRawFallback } from '../core/ai/fallback'
import { interpretReply } from '../core/ai/interpret'
import { buildUserPrompt, SYSTEM_PROMPT } from '../core/ai/prompt'
import { insertImages, splitImageUnits } from '../core/parse/images'
import { splitUnits } from '../core/parse/units'
import { activeAi } from '../db/cards'
import { newId, type NovelDb } from '../db/schema'
import { getSettings, recordUsage } from '../db/settings'
import { batchNeedsWork, commitBatch, loadCharacters } from './commit'

/** 一批的结果不合格时一共问 AI 几次（需求 AI-05：重试一次） */
export const CONTENT_ATTEMPTS = 2

export interface RunDeps {
  db: NovelDb
  /** 调一次 AI；测试里换成假的 */
  chat: (ai: AiSettings, messages: ChatMessage[]) => Promise<ChatResult>
  /** 让"检查合并 + 存"一个一个来 */
  serialize: <T>(task: () => Promise<T>) => Promise<T>
}

export type RunOutcome = { type: 'done' } | { type: 'stopped'; error: AiError }

/**
 * 处理一章的第 batch 批（设计文档 6.4）：问 AI → 检查合并 → 存。
 * 不合格就再问一次，还不行就按原文发；连不上、Key 不对这类问题返回 stopped，由队列决定重试还是停下。
 */
export async function runBatch(deps: RunDeps, chapterId: string, batch: number): Promise<RunOutcome> {
  const { db, chat, serialize } = deps
  const chapter = await db.chapters.get(chapterId)
  if (!chapter || !batchNeedsWork(chapter, batch)) return { type: 'done' }
  const units = splitUnits(chapter.rawText)
  const spec = splitBatches(units)[batch]
  if (!spec) throw new Error(`第 ${batch} 批不存在`)
  const batchUnits = unitsOfBatch(units, spec)
  // 插图不交给 AI，存的时候按原文位置插回去，由小助手发（计划 12）
  const { text: output, images } = splitImageUnits(batchUnits.output)
  const context = splitImageUnits(batchUnits.context).text

  /** 不问 AI 直接存：按原文发（fallback），或者这一批只有插图 */
  const commitWithoutAi = async (rawFallback: boolean): Promise<RunOutcome> => {
    await serialize(async () => {
      const [narrator] = await loadCharacters(db, chapter.bookId)
      if (!narrator) return false // 书已经删了（解散了群聊）
      const messages = insertImages(rawFallback ? buildRawFallback(output, narrator.id) : [], images, narrator.id)
      return commitBatch(
        db,
        chapterId,
        batch,
        rawFallback ? { kind: 'fallback', messages } : { kind: 'ai', output: { messages, newCharacters: [], characterUpdates: [] } },
      )
    })
    return { type: 'done' }
  }
  const fallback = () => commitWithoutAi(true)

  if (output.length === 0) return commitWithoutAi(false)
  // 太大的一批（比如整章只有一段）直接按原文发，不硬拆
  if (lengthOf(output) > MAX_AI_BATCH_CHARS) return fallback()

  const ai = activeAi(await getSettings(db))
  /** 记账（计划 7）：群名取现在的，书已经删了就空着 */
  const record = async (reply: Extract<ChatResult, { ok: true }>): Promise<void> => {
    const book = await db.books.get(chapter.bookId)
    await recordUsage(db, {
      at: Date.now(),
      bookId: chapter.bookId,
      chapterId,
      groupName: book?.groupName ?? '',
      model: reply.model ?? ai.model,
      ...(reply.usage ?? { hit: 0, miss: 0, output: 0, total: reply.tokens }),
    })
  }
  /** 上一次没通过检查的原因，重试时告诉 AI；被截断、被拒的没有 */
  let problem: string | undefined
  for (let attempt = 0; attempt < CONTENT_ATTEMPTS; attempt++) {
    const characters = await loadCharacters(db, chapter.bookId)
    const reply = await chat(ai, [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(characters, context, output, problem) },
    ])
    problem = undefined
    if (!reply.ok) {
      if (reply.error.kind === 'truncated') continue
      if (reply.error.kind !== 'rejected') return { type: 'stopped', error: reply.error }
      // 被拒：小请求也被拒说明是设置不对（比如模型名写错），停下；小请求能通说明是这段内容被拒，算不合格
      const probe = await chat(ai, PROBE_MESSAGES)
      if (probe.ok) await record(probe)
      else if (probe.error.kind !== 'truncated') return { type: 'stopped', error: probe.error }
      continue
    }
    await record(reply)
    // 用存之前重新读出来的人物表：别的批可能刚加了同一个新人物
    const checked = await serialize(async (): Promise<{ ok: true } | { ok: false; reason: string }> => {
      // 等回复的时候章节可能被删了（解散了群聊），或者这一批已经存好了（整章重来的已经有新结果了）：不用再存
      const current = await db.chapters.get(chapterId)
      if (!current || !batchNeedsWork(current, batch)) return { ok: true }
      const latest = await loadCharacters(db, chapter.bookId)
      const r = interpretReply(reply.content, output, latest, newId)
      if (!r.ok) return r
      const messages = insertImages(r.output.messages, images, latest.find((c) => c.isNarrator)!.id)
      await commitBatch(db, chapterId, batch, { kind: 'ai', output: { ...r.output, messages } })
      return { ok: true }
    })
    if (checked.ok) return { type: 'done' }
    problem = checked.reason
  }
  return fallback()
}
