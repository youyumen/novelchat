import type { MessageDraft } from '../core/model'
import { messagesOf } from '../db/queries'
import type { MessageRow, NovelDb, RedoResult } from '../db/schema'
import { redoReady, SEQ_STRIDE } from './commit'
import { isByYou } from './timeline'

/** 换上要做的事（一个事务里做） */
export interface RedoPlan {
  /** 要删的旧消息 */
  remove: number[]
  /** 要加的新消息 */
  add: Omit<MessageRow, 'id'>[]
  /** 挪了位置的你的消息 */
  move: { id: number; seq: number; sub: number }[]
  /** 换上以后这一章已经发出的条数 */
  sentCount: number
}

const batchOf = (seq: number) => Math.floor(seq / SEQ_STRIDE)
const firstUnit = (m: Pick<MessageRow, 'unitIds'>) => Math.min(...m.unitIds)
const lastUnit = (m: Pick<MessageRow, 'unitIds'>) => Math.max(...m.unitIds)

/** 这一章已经发出的 AI 消息在哪几批（从小到大）。messages 按 seq、sub 排好 */
export function sentBatches(messages: MessageRow[], sentCount: number): number[] {
  const batches = new Set(messages.slice(0, sentCount).filter((m) => !isByYou(m)).map((m) => batchOf(m.seq)))
  return [...batches].sort((a, b) => a - b)
}

/**
 * 整章重来全好了，算怎么换上（设计 `2026-12-13-novelchat-redo-design.md` 第 4 节）。
 * messages：这一章现在的全部消息，按 seq、sub 排好；sentCount：已经发出的条数；results：每批的新结果。
 * - 有新结果的批：旧的 AI 消息全删，新消息照常编号（第几批 × SEQ_STRIDE + 批内第几条）；null 的批留旧的。
 * - 你的消息：原来接在哪条 AI 消息后面，就看那条的最后一个小块（那条没有小块就往前找）；
 *   换上以后接在"第一个小块不晚于它"的最后一条 AI 消息后面，一条都没有就放在这一章最前面（seq -1）；同一处的几条按原来的先后。
 * - 发到哪里：原来发出的 AI 消息里最后一个小块；第一个小块不晚于它的 AI 消息都算发出（跨过这一处的那条也算）。你的消息都算发出。
 * - 换场景的行：小块一样的新消息带上旧的发出时间。
 */
export function planRedo(
  chapter: { id: string; bookId: string },
  messages: MessageRow[],
  sentCount: number,
  results: RedoResult[],
): RedoPlan {
  const replaced = new Map<number, MessageDraft[]>()
  for (const r of results) if (r.messages !== null) replaced.set(r.batch, r.messages)
  const isReplaced = (m: MessageRow) => !isByYou(m) && replaced.has(batchOf(m.seq))

  const oldAi = messages.filter((m) => !isByYou(m))
  const sentAi = messages.slice(0, sentCount).filter((m) => !isByYou(m) && m.unitIds.length > 0)
  const sentUpTo = sentAi.length === 0 ? -Infinity : Math.max(...sentAi.map(lastUnit))
  const keyOf = (units: number[]) => units.join(',')
  const gapTimes = new Map(oldAi.flatMap((m) => (m.sentAt === undefined ? [] : [[keyOf(m.unitIds), m.sentAt] as const])))

  const add: Omit<MessageRow, 'id'>[] = [...replaced].flatMap(([batch, drafts]) =>
    drafts.map((d, i) => {
      const sentAt = gapTimes.get(keyOf(d.unitIds))
      return { ...d, bookId: chapter.bookId, chapterId: chapter.id, seq: batch * SEQ_STRIDE + i, sub: 0, ...(sentAt === undefined ? {} : { sentAt }) }
    }),
  )
  const ai: Pick<MessageRow, 'seq' | 'unitIds'>[] = [...oldAi.filter((m) => !isReplaced(m)), ...add].sort((a, b) => a.seq - b.seq)

  /** 你的消息原来接着的那处：那条 AI 消息（没有小块就往前找）的最后一个小块；前面都没有是 null */
  const anchorUnit = (seq: number): number | null => {
    const before = oldAi.filter((m) => m.seq <= seq && m.unitIds.length > 0)
    const last = before[before.length - 1]
    return last ? lastUnit(last) : null
  }
  const newSeqOf = (m: MessageRow): number => {
    if (m.seq < 0 || !replaced.has(batchOf(m.seq))) return m.seq
    const unit = anchorUnit(m.seq)
    if (unit === null) return -1
    const at = ai.filter((r) => r.unitIds.length > 0 && firstUnit(r) <= unit)
    return at[at.length - 1]?.seq ?? -1
  }

  const move: RedoPlan['move'] = []
  const subs = new Map<number, number>()
  const yours = messages.filter(isByYou).map((m) => {
    const seq = newSeqOf(m)
    const sub = (subs.get(seq) ?? 0) + 1
    subs.set(seq, sub)
    if (seq !== m.seq || sub !== m.sub) move.push({ id: m.id, seq, sub })
    return { seq, sub, sent: true }
  })

  const ordered = [
    ...ai.map((m) => ({ seq: m.seq, sub: 0, sent: m.unitIds.length > 0 && firstUnit(m) <= sentUpTo })),
    ...yours,
  ].sort((a, b) => a.seq - b.seq || a.sub - b.sub)
  let count = 0
  ordered.forEach((m, i) => {
    if (m.sent) count = i + 1
  })

  return { remove: oldAi.filter(isReplaced).map((m) => m.id), add, move, sentCount: count }
}

/**
 * 重做这几批（需求 AI-08）：删掉它们的 AI 消息（你的消息不动），从 doneBatches 里去掉，章节改回 pending，预处理会重新做。
 * 只给一条消息都还没发进群的批用。整章都重做时 rawFallback 清掉（按原文发的那批也重做了）。
 * 返回重做了几批（本来就没存过的不算）
 */
export async function resetBatches(db: NovelDb, chapterId: string, batches: number[]): Promise<number> {
  return db.transaction('rw', [db.chapters, db.messages], async () => {
    const chapter = await db.chapters.get(chapterId)
    const drop = new Set(batches.filter((b) => chapter?.doneBatches.includes(b)))
    if (!chapter || drop.size === 0) return 0
    const old = (await messagesOf(db, chapterId)).filter((m) => !isByYou(m) && drop.has(batchOf(m.seq)))
    await db.messages.bulkDelete(old.map((m) => m.id))
    const doneBatches = chapter.doneBatches.filter((b) => !drop.has(b))
    await db.chapters.update(chapterId, {
      doneBatches,
      status: 'pending',
      failReason: undefined,
      rawFallback: doneBatches.length === 0 ? false : chapter.rawFallback,
    })
    return drop.size
  })
}

/** 整章重来：这几批（有消息已经发进群的）的新结果先存在章节上，全好了再换上；以前存着的新结果作废。没有要换的批就清掉 redo */
export async function startRedo(db: NovelDb, chapterId: string, batches: number[]): Promise<void> {
  await db.chapters.update(chapterId, { redo: batches.length === 0 ? undefined : { batches: [...batches], results: [] } })
}

/** 整章重来的新结果都好了：一个事务里换上（见 planRedo），改发出的条数，清掉 redo。没有在等换上的返回 false */
export async function applyRedo(db: NovelDb, chapterId: string): Promise<boolean> {
  return db.transaction('rw', [db.chapters, db.messages], async () => {
    const chapter = await db.chapters.get(chapterId)
    if (!chapter || !redoReady(chapter)) return false
    const plan = planRedo(chapter, await messagesOf(db, chapterId), chapter.sentCount, chapter.redo!.results)
    await db.messages.bulkDelete(plan.remove)
    await db.messages.bulkAdd(plan.add)
    for (const m of plan.move) await db.messages.update(m.id, { seq: m.seq, sub: m.sub })
    await db.chapters.update(chapterId, { sentCount: plan.sentCount, redo: undefined })
    return true
  })
}
