import { describe, expect, it } from 'vitest'
import { chapterTimes, formatChatTime, formatListTime, HOUR, MINUTE } from '../../src/core/read/fakeTime'

/** 本地时间（测试和电脑的时区无关） */
const at = (y: number, mo: number, d: number, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi).getTime()

describe('chapterTimes', () => {
  const latest = at(2026, 12, 8, 15, 0) + 25_000 // 带秒数
  const sent1 = at(2026, 12, 8, 9, 12) + 7_000
  const sent3 = at(2026, 12, 8, 14, 40) + 3_000

  it('记了发进群时间的章节就用它（真实时间，不取整）', () => {
    expect(chapterTimes([{ index: 1, sentAt: sent1 }, { index: 3, sentAt: sent3 }], latest, 7)).toEqual([sent1, sent3])
  })

  it('没记的（1.0.8 以前进群的）从下面一章往前倒推 1 到 3 小时，整分钟；每次一样，换 seed 不一样', () => {
    const old = Array.from({ length: 50 }, (_, index) => ({ index }))
    const times = chapterTimes([...old, { index: 50, sentAt: sent3 }], latest, 12345)
    const gaps = times.slice(1).map((t, i) => t - times[i]!)
    expect(gaps.every((g) => g >= HOUR && g < 3 * HOUR + MINUTE)).toBe(true)
    expect(new Set(gaps).size).toBeGreaterThan(10) // 间隔不是都一样
    expect(times.slice(0, 50).every((t) => t % MINUTE === 0)).toBe(true)
    expect(chapterTimes([...old, { index: 50, sentAt: sent3 }], latest, 12345)).toEqual(times)
    expect(chapterTimes([...old, { index: 50, sentAt: sent3 }], latest, 54321)).not.toEqual(times)
  })

  it('最后一章没记就是 latest；中间夹着记了的，从它往前推', () => {
    const times = chapterTimes([{ index: 0 }, { index: 1, sentAt: sent1 }, { index: 2 }], latest, 7)
    expect(times[2]).toBe(latest)
    expect(times[1]).toBe(sent1)
    expect(sent1 - times[0]!).toBeGreaterThanOrEqual(HOUR)
    expect(sent1 - times[0]!).toBeLessThan(3 * HOUR + MINUTE)
  })

  it('一章都没有时是空的', () => {
    expect(chapterTimes([], latest, 1)).toEqual([])
  })
})

describe('formatChatTime', () => {
  const now = at(2026, 12, 4, 10, 0) // 星期五

  it('今天只写时间，昨天写"昨天"', () => {
    expect(formatChatTime(at(2026, 12, 4, 9, 5), now)).toBe('上午09:05')
    expect(formatChatTime(at(2026, 12, 3, 21, 30), now)).toBe('昨天 下午09:30')
  })

  it('一周内写星期几，再早写日期；不是今年的写上年份', () => {
    expect(formatChatTime(at(2026, 12, 1, 21, 30), now)).toBe('星期二 下午09:30')
    expect(formatChatTime(at(2026, 11, 28, 8, 0), now)).toBe('星期六 上午08:00')
    expect(formatChatTime(at(2026, 11, 27, 8, 0), now)).toBe('11月27日 上午08:00')
    expect(formatChatTime(at(2025, 11, 3, 21, 30), now)).toBe('2025年11月3日 下午09:30')
  })

  it('跨年：12 月 31 日在 1 月 1 日是"昨天"；12 月 28 日在 1 月 3 日写星期几', () => {
    expect(formatChatTime(at(2026, 12, 31, 23, 59), at(2027, 1, 1, 0, 1))).toBe('昨天 下午11:59')
    expect(formatChatTime(at(2026, 12, 28, 8, 0), at(2027, 1, 3, 10, 0))).toBe('星期一 上午08:00')
  })
})

describe('formatListTime', () => {
  const now = at(2026, 12, 4, 21, 30) // 星期五

  it('今天写钟点；昨天、一周内只写"昨天""周几"；今年写月日；更早带年份', () => {
    expect(formatListTime(at(2026, 12, 4, 8, 5), now)).toBe('上午8:05')
    expect(formatListTime(at(2026, 12, 3, 23, 59), now)).toBe('昨天')
    expect(formatListTime(at(2026, 12, 1, 9, 0), now)).toBe('周二')
    expect(formatListTime(at(2026, 11, 27, 9, 0), now)).toBe('11月27日')
    expect(formatListTime(at(2025, 11, 3, 9, 0), now)).toBe('2025年11月3日')
  })

  it('12 小时制：中午 12 点是"下午12"，半夜 0 点是"上午12"', () => {
    expect(formatListTime(at(2026, 12, 4, 12, 30), now)).toBe('下午12:30')
    expect(formatListTime(at(2026, 12, 4, 0, 5), now)).toBe('上午12:05')
    expect(formatChatTime(at(2026, 12, 4, 13, 5), now)).toBe('下午01:05')
  })
})
