import { lengthOf, MAX_AI_BATCH_CHARS, splitBatches, unitsOfBatch } from '../core/ai/batches'
import { PROBE_MESSAGES, type AiError, type AiSettings, type ChatMessage, type ChatResult } from '../core/ai/chat'
import { buildRawFallback } from '../core/ai/fallback'
import { mergeCharacters, mergeResult } from '../core/ai/merge'
import { buildUserPrompt, SYSTEM_PROMPT } from '../core/ai/prompt'
import { recognize, type Ask } from '../core/ai/recognize'
import { insertImages, splitImageUnits } from '../core/parse/images'
import { splitUnits } from '../core/parse/units'
import { activeAi } from '../db/cards'
import { newId, type NovelDb } from '../db/schema'
import { getSettings, recordUsage } from '../db/settings'
import { batchNeedsWork, commitBatch, loadCharacters } from './commit'

export interface RunDeps {
  db: NovelDb
  /** 调一次 AI；测试里换成假的 */
  chat: (ai: AiSettings, messages: ChatMessage[]) => Promise<ChatResult>
  /** 让"检查合并 + 存"一个一个来 */
  serialize: <T>(task: () => Promise<T>) => Promise<T>
}

export type RunOutcome = { type: 'done' } | { type: 'stopped'; error: AiError }

/**
 * 处理一章的第 batch 批（设计文档 6.4）：问 AI、检查、修（recognize）→ 合并 → 存。
 * 整批都没法用才按原文发；连不上、Key 不对这类问题返回 stopped，由队列决定重试还是停下。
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
  /** 小请求已经通过一次：设置没问题，再被拒就是内容被拒，不用再试 */
  let settingsOk = false
  const ask: Ask = async (askContext, askUnits, found, problem) => {
    // 一批可能要问好几次：中间章节被删了（解散了群聊），或者已经存好了，就不用再问
    const current = await db.chapters.get(chapterId)
    if (!current || !batchNeedsWork(current, batch)) return { type: 'gone' }
    const saved = await loadCharacters(db, chapter.bookId)
    const characters = [...saved.filter((c) => c.isNarrator), ...mergeCharacters(found, saved, newId).people]
    const reply = await chat(ai, [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'user', content: buildUserPrompt(characters, askContext, askUnits, problem) },
    ])
    if (reply.ok) {
      settingsOk = true
      await record(reply)
      return { type: 'reply', content: reply.content, characters }
    }
    if (reply.error.kind === 'truncated') return { type: 'truncated' }
    if (reply.error.kind !== 'rejected') return { type: 'stopped', error: reply.error }
    // 被拒：小请求也被拒说明是设置不对（比如模型名写错），停下；小请求能通说明是这段内容被拒
    if (!settingsOk) {
      const probe = await chat(ai, PROBE_MESSAGES)
      if (probe.ok) await record(probe)
      else if (probe.error.kind !== 'truncated') return { type: 'stopped', error: probe.error }
      settingsOk = true
    }
    return { type: 'refused' }
  }

  const recognized = await recognize(ask, output, context)
  if (recognized.type === 'stopped') return recognized
  if (recognized.type === 'gone') return { type: 'done' }
  if (recognized.raw) return fallback()
  await serialize(async () => {
    // 用存之前重新读出来的人物表：别的批可能刚加了同一个新人物
    const latest = await loadCharacters(db, chapter.bookId)
    const narrator = latest.find((c) => c.isNarrator)
    if (!narrator) return false // 等回复的时候书删了（解散了群聊）
    const merged = mergeResult(output, recognized.result, latest, newId)
    return commitBatch(db, chapterId, batch, { kind: 'ai', output: { ...merged, messages: insertImages(merged.messages, images, narrator.id) } })
  })
  return { type: 'done' }
}
