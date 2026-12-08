import { chapterTimes } from '../core/read/fakeTime'
import { gapTimes, isSceneBreak } from '../core/read/sceneBreak'
import type { ChapterRow, MessageRow, ReadPosition } from '../db/schema'
import { readyBatchCount, SEQ_STRIDE } from './commit'

/**
 * 聊天记录里的一项：章节分隔条（假时间，点一下显示章节名）、进群提示、换场景的时间、消息。
 * gap：旁白里只有符号的一行（"★　★　★"），显示成居中灰字的时间；带着原来那条消息，阅读位置可能落在它上面
 */
export type TimelineItem =
  | { type: 'divider'; chapterId: string; title: string; time: number }
  | { type: 'join'; characterId: string }
  | { type: 'gap'; message: MessageRow; time: number }
  | { type: 'message'; message: MessageRow }

/** 你做的事：你发的消息、你改群名的灰字（计划 8）。不等 AI、不算新消息、不算谁说的话 */
export const isByYou = (m: Pick<MessageRow, 'kind'>): boolean => m.kind === 'mine' || m.kind === 'rename'

/** 旁白里换场景的分隔行（设计文档第 5 节） */
export const isGap = (m: MessageRow): boolean => m.kind === 'narration' && isSceneBreak(m.text)

/**
 * 一章里现在能发的条数（设计文档 6.5、6.6）：从第 0 批起连着存好的几批的消息，加上你发的消息和改群名的灰字。
 * 消息按 seq、sub 排好以后，它们正好在最前面。
 */
export function readyCount(chapter: ChapterRow, messages: MessageRow[]): number {
  const limit = readyBatchCount(chapter) * SEQ_STRIDE
  return messages.filter((m) => isByYou(m) || m.seq < limit).length
}

/** 整章都生成好了，也都发出去了 */
export function fullySent(chapter: ChapterRow, messages: MessageRow[]): boolean {
  return chapter.status === 'done' && chapter.sentCount >= messages.length
}

/** 按字数算等多久时的字数：消息文字加上括号里的动作 */
export const charsOf = (m: MessageRow): number => m.text.length + (m.action?.length ?? 0)

/** 显示范围（设计文档 6.7）：已经进群、而且不排在正在发的那一章后面的章节，按书里的顺序 */
export function visibleChapters(chapters: ChapterRow[], activeIndex: number): ChapterRow[] {
  return chapters.filter((c) => c.sentCount > 0 && c.index <= activeIndex).sort((a, b) => a.index - b.index)
}

/**
 * 聊天记录（设计文档第 5 节"显示时计算"）：每章开头一个分隔条，然后是这一章已经发出的消息；
 * 每个人物在显示的消息里最早一条之前，加一条进群提示（旁白、某人、你自己没有）；
 * 旁白里换场景的行换成时间。
 * 时间都是发进群的真实时间：分隔条是这一章的 sentAt，换场景的行是它自己的 sentAt。1.0.8 以前发的没记，就估一个：
 * 章节见 chapterTimes；换场景的行见 gapTimes（种子是 seed + 章节 index × 1000），不晚于下面一章的时间、最后一章不晚于 latest。
 * 跳过章会让时间倒着走：比上面早的时间写成上面那个时间，从上往下不倒退。
 * chapters：要显示的章节（visibleChapters 的结果）；messagesOf：一章的全部消息，按 seq、sub 排好；
 * latest：最后一章没记时间时用它（这本书打开的时间）；seed：这本书的 fakeTimeSeed
 */
export function buildTimeline(
  chapters: ChapterRow[],
  messagesOf: (chapterId: string) => MessageRow[],
  narratorId: string,
  latest: number,
  seed = 0,
): TimelineItem[] {
  const items: TimelineItem[] = []
  const joined = new Set<string>()
  const times = chapterTimes(chapters, latest, seed)
  let shownTime = -Infinity
  const notBefore = (time: number) => (shownTime = Math.max(shownTime, time))
  chapters.forEach((chapter, i) => {
    const time = times[i]!
    items.push({ type: 'divider', chapterId: chapter.id, title: chapter.title, time: notBefore(time) })
    const sent = messagesOf(chapter.id).slice(0, chapter.sentCount)
    const guesses = gapTimes(time, times[i + 1] ?? latest, sent.filter(isGap).length, seed + chapter.index * 1000)
    let gapAt = 0
    for (const message of sent) {
      if (isGap(message)) {
        const guess = guesses[gapAt++]!
        items.push({ type: 'gap', message, time: notBefore(message.sentAt ?? guess) })
        continue
      }
      const who = isByYou(message) ? null : message.speakerId
      if (who !== null && who !== narratorId && !joined.has(who)) {
        joined.add(who)
        items.push({ type: 'join', characterId: who })
      }
      items.push({ type: 'message', message })
    }
  })
  return items
}

/**
 * 右下角"N 条新消息"（需求 READ-12）：读到的那条消息所在的章节里，后面已经发出的条数（不算你自己发的、改群名的灰字，也不算换场景的行）；
 * 已经读到这一章最后一条时，算下一章已经发出的条数。lastId：点一下跳到的消息（那一章已经发出的最后一条）。
 * 还没读过（readMessageId 是 null）就从第一章开头算。
 */
export function unreadBelow(items: TimelineItem[], readMessageId: number | null): { count: number; lastId: number | null } {
  const messages = items.flatMap((item) => (item.type === 'message' || item.type === 'gap' ? [item.message] : []))
  const gapIds = new Set(items.flatMap((item) => (item.type === 'gap' ? [item.message.id] : [])))
  const none = { count: 0, lastId: null }
  if (messages.length === 0) return none
  const readAt = readMessageId === null ? -1 : messages.findIndex((m) => m.id === readMessageId)
  const countIn = (chapterId: string) => {
    let count = 0
    let lastId = 0
    messages.forEach((m, i) => {
      if (m.chapterId !== chapterId) return
      lastId = m.id
      if (i > readAt && !isByYou(m) && !gapIds.has(m.id)) count++
    })
    return { count, lastId }
  }
  const chapterIds = [...new Set(messages.map((m) => m.chapterId))]
  const current = readAt === -1 ? chapterIds[0]! : messages[readAt]!.chapterId
  const here = countIn(current)
  if (here.count > 0) return here
  const next = chapterIds[chapterIds.indexOf(current) + 1]
  const there = next === undefined ? null : countIn(next)
  return there && there.count > 0 ? there : none
}

/**
 * 读到哪里（设计文档第 5 节）：用原文小块编号记，AI 重新处理后也能找回。
 * 你发的消息没有小块，用它前面最近一条有小块的消息；前面没有就记 0（这一章开头）。
 * chapterMessages：这一章的消息，按 seq、sub 排好；消息不在里面就返回 0，调用的人要保证它在
 */
export function positionOf(message: MessageRow, chapterMessages: MessageRow[]): ReadPosition {
  for (let i = chapterMessages.findIndex((m) => m.id === message.id); i >= 0; i--) {
    const m = chapterMessages[i]!
    if (m.unitIds.length > 0) return { chapterId: message.chapterId, unitId: Math.max(...m.unitIds) }
  }
  return { chapterId: message.chapterId, unitId: 0 }
}

/**
 * 找回读到的那条消息：用到这个小块、或者在它前面的最后一条；都没有就是这一章第一条。
 * sentMessages：这一章已经发出的消息，按 seq、sub 排好。返回消息的 id；这一章一条都没发出返回 null
 */
export function findPosition(position: ReadPosition, sentMessages: MessageRow[]): number | null {
  let found: MessageRow | undefined
  for (const m of sentMessages) {
    if (m.unitIds.length > 0 && Math.min(...m.unitIds) <= position.unitId) found = m
  }
  return (found ?? sentMessages[0])?.id ?? null
}
