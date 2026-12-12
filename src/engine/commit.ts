import type { MergeOutput } from '../core/ai/merge'
import type { MessageDraft } from '../core/model'
import type { ChapterRow, CharacterRow, NovelDb } from '../db/schema'

/** 第 b 批的第 i 条消息：seq = b × SEQ_STRIDE + i（一批不会有这么多条） */
export const SEQ_STRIDE = 10_000

/** 一批的结果：AI 的（检查合并过），或者按原文发的 */
export type BatchResult = { kind: 'ai'; output: MergeOutput } | { kind: 'fallback'; messages: MessageDraft[] }

/** 从第 0 批起连着好了几批：这几批的消息可以发了 */
export function readyBatchCount(chapter: Pick<ChapterRow, 'doneBatches'>): number {
  let n = 0
  while (chapter.doneBatches.includes(n)) n++
  return n
}

/** 本书的人物：旁白在最前，其他按出场顺序 */
export async function loadCharacters(db: NovelDb, bookId: string): Promise<CharacterRow[]> {
  const rows = await db.characters.where('bookId').equals(bookId).toArray()
  return rows.sort((a, b) => Number(b.isNarrator) - Number(a.isNarrator) || a.colorIndex - b.colorIndex)
}

/**
 * 把一章第 batch 批的结果存进数据库（一个事务）：新人物、新别名、消息、章节进度。
 * 章节已经删了，或者这一批已经存过，什么都不做，返回 false。
 */
export async function commitBatch(db: NovelDb, chapterId: string, batch: number, result: BatchResult): Promise<boolean> {
  return db.transaction('rw', [db.chapters, db.characters, db.messages], async () => {
    const chapter = await db.chapters.get(chapterId)
    if (!chapter || chapter.doneBatches.includes(batch)) return false
    const { bookId } = chapter

    let drafts: MessageDraft[]
    if (result.kind === 'ai') {
      const { newCharacters, characterUpdates, messages } = result.output
      const people = await db.characters.where('bookId').equals(bookId).filter((c) => !c.isNarrator).count()
      await db.characters.bulkAdd(
        newCharacters.map((c, i): CharacterRow => ({
          id: c.id,
          bookId,
          name: c.name,
          aliases: [...c.aliases],
          colorIndex: people + i,
          isNarrator: false,
          seen: false,
          ...(c.titleName === undefined ? {} : { titleName: c.titleName }),
        })),
      )
      for (const u of characterUpdates) await db.characters.update(u.id, { name: u.name, aliases: [...u.aliases] })
      drafts = messages
    } else {
      drafts = result.messages
    }

    await db.messages.bulkAdd(drafts.map((m, i) => ({ ...m, bookId, chapterId, seq: batch * SEQ_STRIDE + i, sub: 0 })))

    const doneBatches = [...chapter.doneBatches, batch].sort((a, b) => a - b)
    await db.chapters.update(chapterId, {
      doneBatches,
      status: doneBatches.length >= chapter.batchCount ? 'done' : 'pending',
      rawFallback: chapter.rawFallback || result.kind === 'fallback',
      failReason: undefined,
    })
    return true
  })
}
