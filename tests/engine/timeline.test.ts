import { describe, expect, it } from 'vitest'
import type { ChapterRow, MessageRow } from '../../src/db/schema'
import {
  buildTimeline,
  findPosition,
  fullySent,
  messagesBy,
  positionOf,
  readyCount,
  searchMessages,
  unreadBelow,
  visibleChapters,
  type TimelineItem,
} from '../../src/engine/timeline'

const chapter = (index: number, sentCount: number, more: Partial<ChapterRow> = {}): ChapterRow => ({
  id: `c${index}`,
  bookId: 'b',
  index,
  title: `第${index}章`,
  rawText: '',
  isPreface: false,
  batchCount: 2,
  doneBatches: [0, 1],
  status: 'done',
  sentCount,
  rawFallback: false,
  ...more,
})

let nextId = 1
/** 一条消息：speakerId 是 n 的是旁白 */
const msg = (chapterId: string, seq: number, more: Partial<MessageRow> = {}): MessageRow => ({
  id: nextId++,
  bookId: 'b',
  chapterId,
  seq,
  sub: 0,
  unitIds: [seq % 10_000 + 1],
  kind: 'narration',
  text: `${chapterId}-${seq}`,
  speakerId: 'n',
  ...more,
})
const mine = (chapterId: string, seq: number, sub = 1, text = '感言') =>
  msg(chapterId, seq, { sub, kind: 'mine', unitIds: [], speakerId: null, text })
const texts = (items: TimelineItem[]) =>
  items.map((i) => (i.type === 'message' ? i.message.text : i.type === 'join' ? `进群:${i.characterId}` : i.type === 'gap' ? `换场景:${i.message.text}` : `分隔:${i.chapterId}`))

describe('readyCount、fullySent', () => {
  it('从第 0 批起连着存好的批，加上你发的消息，才能发', () => {
    const c = chapter(1, 0, { doneBatches: [1], status: 'pending' }) // 第 1 批先好了，第 0 批还没好
    const list = [mine('c1', -1), msg('c1', 10_000), msg('c1', 10_001)]
    expect(readyCount(c, list)).toBe(1)
    expect(readyCount({ ...c, doneBatches: [0, 1] }, [msg('c1', 0), ...list.slice(1)])).toBe(3)
  })

  it('整章生成好了、也都发出去了才算发完', () => {
    const list = [msg('c1', 0), msg('c1', 1)]
    expect(fullySent(chapter(1, 2), list)).toBe(true)
    expect(fullySent(chapter(1, 1), list)).toBe(false)
    expect(fullySent(chapter(1, 2, { status: 'pending' }), list)).toBe(false)
  })

  it('你发的消息也算在已发出的条数里', () => {
    const list = [msg('c1', 0), mine('c1', 0)]
    expect(fullySent(chapter(1, 2), list)).toBe(true)
    expect(fullySent(chapter(1, 1), list)).toBe(false)
  })
})

describe('visibleChapters', () => {
  it('已经进群、不排在正在发的那一章后面的才显示', () => {
    const chapters = [chapter(3, 5), chapter(0, 2), chapter(1, 0), chapter(2, 1), chapter(4, 0)]
    expect(visibleChapters(chapters, 2).map((c) => c.id)).toEqual(['c0', 'c2'])
    expect(visibleChapters(chapters, 4).map((c) => c.id)).toEqual(['c0', 'c2', 'c3'])
  })
})

describe('buildTimeline', () => {
  it('每章一个分隔条，只显示已经发出的；人物第一条消息前面有进群提示，旁白、某人、你没有', () => {
    const lists: Record<string, MessageRow[]> = {
      c0: [msg('c0', 0), msg('c0', 1, { kind: 'dialogue', speakerId: 'p1', text: '林晚说' }), mine('c0', 1), msg('c0', 2, { speakerId: null, text: '某人说' })],
      c2: [msg('c2', 0, { kind: 'action', speakerId: 'p1', text: '林晚笑' }), msg('c2', 1, { kind: 'dialogue', speakerId: 'p2', text: '陈默说' }), msg('c2', 2, { speakerId: 'p3', text: '没发' })],
    }
    const items = buildTimeline([chapter(0, 4, { sentAt: 100 }), chapter(2, 2, { sentAt: 300 })], (id) => lists[id] ?? [], 'n', 999)
    expect(texts(items)).toEqual(['分隔:c0', 'c0-0', '进群:p1', '林晚说', '感言', '某人说', '分隔:c2', '林晚笑', '进群:p2', '陈默说'])
    expect(items[0]).toEqual({ type: 'divider', chapterId: 'c0', title: '第0章', time: 100 })
    expect(items[6]).toMatchObject({ type: 'divider', time: 300 })
  })

  const MIN = 60_000
  const scenes = (): Record<string, MessageRow[]> => ({
    c0: [msg('c0', 0), msg('c0', 1, { text: '★　★　★' }), msg('c0', 2, { kind: 'dialogue', speakerId: 'p1', text: '……' }), msg('c0', 3, { text: '***' })],
  })
  const gapsOf = (items: TimelineItem[]) => items.flatMap((i) => (i.type === 'gap' ? [i] : []))

  it('旁白里只有符号的行换成时间：它发进群的时间；人物说的"……"照样是消息', () => {
    const lists = scenes()
    lists.c0![1]!.sentAt = 1003 * MIN
    lists.c0![3]!.sentAt = 1017 * MIN
    const items = buildTimeline([chapter(0, 4, { sentAt: 1000 * MIN })], (id) => lists[id] ?? [], 'n', 1100 * MIN, 42)
    expect(items.map((i) => i.type)).toEqual(['divider', 'message', 'gap', 'join', 'message', 'gap'])
    expect(gapsOf(items).map((g) => [g.message.text, g.time])).toEqual([['★　★　★', 1003 * MIN], ['***', 1017 * MIN]])
  })

  it('没记时间的换场景行（1.0.8 以前发的）估一个：在这一章和下一章的时间中间，最后一章不晚于 latest；每次一样', () => {
    const lists = scenes()
    const twoChapters = [chapter(0, 4, { sentAt: 1000 * MIN }), chapter(1, 0, { sentAt: 1200 * MIN })]
    const gaps = gapsOf(buildTimeline(twoChapters, (id) => lists[id] ?? [], 'n', 5000 * MIN, 42))
    expect(gaps[0]!.time).toBeGreaterThan(1000 * MIN)
    expect(gaps[1]!.time).toBeGreaterThan(gaps[0]!.time)
    expect(gaps[1]!.time).toBeLessThan(1200 * MIN)
    expect(gapsOf(buildTimeline(twoChapters, (id) => lists[id] ?? [], 'n', 5000 * MIN, 42))).toEqual(gaps)
    const other = gapsOf(buildTimeline(twoChapters, (id) => lists[id] ?? [], 'n', 5000 * MIN, 43))
    expect(other.map((g) => g.time)).not.toEqual(gaps.map((g) => g.time))
    // 只有这一章：不晚于 latest 前 1 分钟
    const last = gapsOf(buildTimeline([chapter(0, 4, { sentAt: 1000 * MIN })], (id) => lists[id] ?? [], 'n', 1005 * MIN, 42))
    expect(last.every((g) => g.time <= 1004 * MIN)).toBe(true)
  })

  it('跳过章、时间倒着走时，比上面早的写成上面那个时间', () => {
    const lists = { c0: [msg('c0', 0)], c1: [msg('c1', 0), msg('c1', 1, { text: '……', sentAt: 400 })], c2: [msg('c2', 0)] }
    const chapters = [chapter(0, 1, { sentAt: 500 }), chapter(1, 2, { sentAt: 300 }), chapter(2, 1, { sentAt: 900 })]
    const items = buildTimeline(chapters, (id) => lists[id as keyof typeof lists] ?? [], 'n', 999)
    expect(items.flatMap((i) => (i.type === 'divider' || i.type === 'gap' ? [i.time] : []))).toEqual([500, 500, 500, 900])
  })
})

describe('unreadBelow', () => {
  const a = [msg('ca', 0), msg('ca', 1), mine('ca', 1), msg('ca', 2)]
  const b = [msg('cb', 0), msg('cb', 1)]
  const items: TimelineItem[] = [...a, ...b].map((message) => ({ type: 'message', message }))

  it('读到的那一章后面还有几条（你自己发的不算）；点一下跳到这一章最后一条', () => {
    expect(unreadBelow(items, a[0]!.id)).toEqual({ count: 2, lastId: a[3]!.id })
  })

  it('读到这一章最后一条时，算下一章；后面没有了就是 0', () => {
    expect(unreadBelow(items, a[3]!.id)).toEqual({ count: 2, lastId: b[1]!.id })
    expect(unreadBelow(items, b[1]!.id)).toEqual({ count: 0, lastId: null })
  })

  it('这一章后面只剩你自己发的消息，也算下一章', () => {
    const rest: TimelineItem[] = [msg('ca', 0), mine('ca', 0), msg('cb', 0), msg('cb', 1)].map((message) => ({ type: 'message', message }))
    const [first, , , last] = rest.map((i) => (i.type === 'message' ? i.message : null))
    expect(unreadBelow(rest, first!.id)).toEqual({ count: 2, lastId: last!.id })
  })

  it('换场景的行不算新消息，但读到它时也能算', () => {
    const scene = msg('cg', 1, { text: '★★★' })
    const list = [msg('cg', 0), scene, msg('cg', 2)]
    const withGap: TimelineItem[] = list.map((message) => (message === scene ? { type: 'gap', message, time: 0 } : { type: 'message', message }))
    expect(unreadBelow(withGap, list[0]!.id)).toEqual({ count: 1, lastId: list[2]!.id })
    expect(unreadBelow(withGap, scene.id)).toEqual({ count: 1, lastId: list[2]!.id })
    expect(unreadBelow(withGap, null)).toEqual({ count: 2, lastId: list[2]!.id })
  })

  it('还没读过就从第一章开头算；没有消息是 0', () => {
    expect(unreadBelow(items, null)).toEqual({ count: 3, lastId: a[3]!.id })
    expect(unreadBelow([], null)).toEqual({ count: 0, lastId: null })
  })
})

describe('positionOf、findPosition', () => {
  const list = [
    mine('c1', -1, 1, '@所有人 从第1章开始'),
    msg('c1', 0, { unitIds: [1, 2] }),
    msg('c1', 1, { unitIds: [3] }),
    msg('c1', 2, { unitIds: [3] }), // 一个小块拆成了两条
    mine('c1', 2),
    msg('c1', 3, { unitIds: [5] }),
  ]

  it('记下用到的最后一个小块；你发的消息用它前面那条的；前面没有就是 0', () => {
    expect(positionOf(list[1]!, list)).toEqual({ chapterId: 'c1', unitId: 2 })
    expect(positionOf(list[4]!, list)).toEqual({ chapterId: 'c1', unitId: 3 })
    expect(positionOf(list[0]!, list)).toEqual({ chapterId: 'c1', unitId: 0 })
  })

  it('找回：用到这个小块的最后一条；小块对不上时取前面最近的一条；都没有就是第一条', () => {
    expect(findPosition({ chapterId: 'c1', unitId: 3 }, list)).toBe(list[3]!.id)
    expect(findPosition({ chapterId: 'c1', unitId: 4 }, list)).toBe(list[3]!.id)
    expect(findPosition({ chapterId: 'c1', unitId: 0 }, list)).toBe(list[0]!.id)
    expect(findPosition({ chapterId: 'c1', unitId: 3 }, [])).toBeNull()
  })

  it('一段拆成好几条：读到中间那条时记下是第几条，能找回同一条', () => {
    expect(positionOf(list[2]!, list)).toEqual({ chapterId: 'c1', unitId: 3, nth: 0 })
    for (const m of list.filter((x) => x.unitIds.length > 0)) expect(findPosition(positionOf(m, list), list)).toBe(m.id)
    // 后面的还没发出来，也认得
    expect(findPosition(positionOf(list[2]!, list), list.slice(0, 3))).toBe(list[2]!.id)
  })

  it('整章重来以后这一段的条数变少了：取这一段最后一条；这一段没有了，取前面最近的一条', () => {
    expect(findPosition({ chapterId: 'c1', unitId: 3, nth: 5 }, list)).toBe(list[3]!.id)
    expect(findPosition({ chapterId: 'c1', unitId: 4, nth: 1 }, list)).toBe(list[3]!.id)
  })
})

describe('searchMessages、messagesBy', () => {
  const c0 = chapter(0, 5, { sentAt: 1000 })
  const c1 = chapter(1, 2, { sentAt: 5000 }) // 第二章发了两条，unsent 还没发
  const a = msg('c0', 0, { text: '夜深了。' })
  const b = msg('c0', 1, { kind: 'dialogue', speakerId: 'lin', text: '你好', action: '笑了笑' })
  const gap = msg('c0', 2, { text: '★　★　★', sentAt: 3000 })
  const me = mine('c0', 2, 1, '标记：好看')
  const late = msg('c0', 3, { kind: 'dialogue', speakerId: 'lin', text: 'Hello 你好' })
  const reply = msg('c1', 0, { kind: 'reply', unitIds: [], text: '好的' })
  const rename = msg('c1', 0, { sub: 2, kind: 'rename', unitIds: [], speakerId: null, text: '好' })
  const unsent = msg('c1', 1, { kind: 'dialogue', speakerId: 'lin', text: '你好吗' })
  const byChapter: Record<string, MessageRow[]> = { c0: [a, b, gap, me, late], c1: [reply, rename, unsent] }
  const items = buildTimeline([c0, c1], (id) => byChapter[id]!, 'n', 9000)
  const ids = (found: { message: MessageRow }[]) => found.map((f) => f.message.id)

  it('按显示的文字找，新的在前；带上群里显示的时间；没发的、换场景、灰字不找', () => {
    expect(ids(searchMessages(items, '你好'))).toEqual([late.id, b.id])
    expect(ids(searchMessages(items, '笑了笑'))).toEqual([b.id]) // 括号里的动作也算
    expect(ids(searchMessages(items, 'hello'))).toEqual([late.id]) // 不分大小写
    expect(ids(searchMessages(items, '好'))).toEqual([reply.id, late.id, me.id, b.id]) // 改群名的灰字不算
    expect(searchMessages(items, '★')).toEqual([])
    expect(searchMessages(items, '  ')).toEqual([])
    expect(searchMessages(items, '你好').map((f) => f.time)).toEqual([3000, 1000]) // 换场景以后用换场景的时间
  })

  it('按群成员找：人物的话；你自己是 me（不含小助手回你的）；小助手是旁白和回你的话', () => {
    expect(ids(messagesBy(items, 'lin'))).toEqual([late.id, b.id])
    expect(ids(messagesBy(items, 'me'))).toEqual([me.id])
    expect(ids(messagesBy(items, 'n'))).toEqual([reply.id, a.id])
  })
})
