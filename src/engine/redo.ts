import type { MessageDraft } from '../core/model'
import type { MessageRow } from '../db/schema'
import { SEQ_STRIDE } from './commit'
import { isByYou } from './timeline'

/** 整章重来时一批的新结果（需求 AI-08）：新消息；null = 两次都没通过检查，这一批留旧的 */
export interface RedoResult {
  batch: number
  messages: MessageDraft[] | null
}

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
