import { describe, expect, it } from 'vitest'
import { MINUTE } from '../../src/core/read/fakeTime'
import { gapTimes, isSceneBreak } from '../../src/core/read/sceneBreak'

describe('isSceneBreak', () => {
  it('只有标点和符号的行是换场景', () => {
    for (const text of ['★　★　★', '***', '……', '* * *', '＊＊＊', '——', '◇◇◇', '~~~', ' ＃ '])
      expect(isSceneBreak(text), text).toBe(true)
  })

  it('有字、字母、数字的不是；空白的也不是', () => {
    for (const text of ['', '   ', '　', '他走了。', '……他走了', 'ABC', '***1***', '第二天', 'Ｏ Ｏ Ｏ'])
      expect(isSceneBreak(text), text).toBe(false)
  })
})

describe('gapTimes', () => {
  const start = new Date(2026, 11, 4, 10, 0).getTime()

  it('没有换场景的行就是空的', () => {
    expect(gapTimes(start, start + 3 * 60 * MINUTE, 0, 7)).toEqual([])
  })

  it('每个比前一个晚 10 到 40 分钟，都是整分钟', () => {
    const times = gapTimes(start, undefined, 20, 7)
    let last = start
    for (const t of times) {
      expect(t % MINUTE).toBe(0)
      expect(t - last).toBeGreaterThanOrEqual(10 * MINUTE)
      expect(t - last).toBeLessThanOrEqual(40 * MINUTE)
      last = t
    }
  })

  it('同样的参数每次一样；多算几个时前面的不变；种子不同就不一样', () => {
    expect(gapTimes(start, undefined, 5, 7)).toEqual(gapTimes(start, undefined, 5, 7))
    expect(gapTimes(start, undefined, 5, 7).slice(0, 3)).toEqual(gapTimes(start, undefined, 3, 7))
    expect(gapTimes(start, undefined, 5, 7)).not.toEqual(gapTimes(start, undefined, 5, 8))
  })

  it('不超过下一章的时间前 1 分钟', () => {
    const next = start + 25 * MINUTE
    const times = gapTimes(start, next, 6, 7)
    expect(times).toHaveLength(6)
    for (let i = 0; i < times.length; i++) {
      expect(times[i]!).toBeLessThanOrEqual(next - MINUTE)
      expect(times[i]!).toBeGreaterThan(start)
      if (i > 0) expect(times[i]!).toBeGreaterThanOrEqual(times[i - 1]!)
    }
    expect(times[5]).toBe(next - MINUTE)
  })
})
