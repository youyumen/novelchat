import { describe, expect, it } from 'vitest'
import type { ChapterRow, MessageRow } from '../../src/db/schema'
import {
  buildTimeline,
  findPosition,
  fullySent,
  positionOf,
  readyCount,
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
  items.map((i) => (i.type === 'message' ? i.message.text : i.type === 'join' ? `进群:${i.characterId}` : `分隔:${i.chapterId}`))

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
    const items = buildTimeline([chapter(0, 4), chapter(2, 2)], (id) => lists[id] ?? [], [100, 200, 300], 'n')
    expect(texts(items)).toEqual(['分隔:c0', 'c0-0', '进群:p1', '林晚说', '感言', '某人说', '分隔:c2', '林晚笑', '进群:p2', '陈默说'])
    expect(items[0]).toEqual({ type: 'divider', chapterId: 'c0', title: '第0章', time: 100 })
    expect(items[6]).toMatchObject({ type: 'divider', time: 300 })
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
})
