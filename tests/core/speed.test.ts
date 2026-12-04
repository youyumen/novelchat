import { describe, expect, it } from 'vitest'
import { sendDelay, shiftSpeed } from '../../src/core/read/speed'

describe('sendDelay', () => {
  it('"中"：0.6 秒 + 每字 0.1 秒，最多 4 秒', () => {
    expect(sendDelay(0, 'normal')).toBe(600)
    expect(sendDelay(4, 'normal')).toBe(1000)
    expect(sendDelay(34, 'normal')).toBe(4000)
    expect(sendDelay(200, 'normal')).toBe(4000)
  })

  it('"快"是一半，"慢"是两倍，"立刻"不等', () => {
    expect(sendDelay(4, 'fast')).toBe(500)
    expect(sendDelay(4, 'slow')).toBe(2000)
    expect(sendDelay(200, 'slow')).toBe(8000)
    expect(sendDelay(200, 'instant')).toBe(0)
  })
})

describe('shiftSpeed', () => {
  it('快点：慢 → 中 → 快 → 立刻；到头不变', () => {
    expect(shiftSpeed('slow', 1)).toBe('normal')
    expect(shiftSpeed('normal', 1)).toBe('fast')
    expect(shiftSpeed('fast', 1)).toBe('instant')
    expect(shiftSpeed('instant', 1)).toBe('instant')
  })

  it('慢点：反过来；到头不变', () => {
    expect(shiftSpeed('instant', -1)).toBe('fast')
    expect(shiftSpeed('normal', -1)).toBe('slow')
    expect(shiftSpeed('slow', -1)).toBe('slow')
  })
})
