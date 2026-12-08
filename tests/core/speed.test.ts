import { describe, expect, it } from 'vitest'
import { DEFAULT_SPEED, INSTANT, normalizeSpeed, sendDelay, shiftSpeed, speedReply } from '../../src/core/read/speed'

describe('sendDelay', () => {
  it('13 档从 8 秒到 0.5 秒，不看字数；默认 3 秒', () => {
    expect([...Array(INSTANT).keys()].map(sendDelay)).toEqual([8000, 6500, 5500, 4500, 4000, 3500, 3000, 2500, 2000, 1600, 1300, 1000, 500])
    expect(sendDelay(DEFAULT_SPEED)).toBe(3000)
  })

  it('"立刻"不等', () => {
    expect(INSTANT).toBe(13)
    expect(sendDelay(INSTANT)).toBe(0)
  })
})

describe('shiftSpeed', () => {
  it('快点快一档，慢点慢一档', () => {
    expect(shiftSpeed(6, 1)).toBe(7)
    expect(shiftSpeed(6, -1)).toBe(5)
    expect(shiftSpeed(12, 1)).toBe(INSTANT)
  })

  it('到头不变', () => {
    expect(shiftSpeed(INSTANT, 1)).toBe(INSTANT)
    expect(shiftSpeed(0, -1)).toBe(0)
  })
})

describe('normalizeSpeed', () => {
  it('以前存的慢、中、快、立刻换成 5.5 秒、3 秒、1.3 秒、立刻', () => {
    expect(['slow', 'normal', 'fast', 'instant'].map((s) => sendDelay(normalizeSpeed(s)))).toEqual([5500, 3000, 1300, 0])
  })

  it('档位原样；不认识的用默认', () => {
    expect(normalizeSpeed(0)).toBe(0)
    expect(normalizeSpeed(INSTANT)).toBe(INSTANT)
    for (const bad of [undefined, null, -1, 14, 2.5, 'toString', 'fast ']) expect(normalizeSpeed(bad)).toBe(DEFAULT_SPEED)
  })
})

describe('speedReply', () => {
  it('换了档：现在每几秒一条；换到"立刻"：有就马上发', () => {
    expect(speedReply(6, 7, 1)).toBe('收到，现在每 2.5 秒一条')
    expect(speedReply(10, 9, -1)).toBe('收到，现在每 1.6 秒一条')
    expect(speedReply(12, INSTANT, 1)).toBe('收到，现在有就马上发')
    expect(speedReply(INSTANT, 12, -1)).toBe('收到，现在每 0.5 秒一条')
  })

  it('到头了：已经最快了、已经最慢了', () => {
    expect(speedReply(INSTANT, INSTANT, 1)).toBe('已经最快了')
    expect(speedReply(0, 0, -1)).toBe('已经最慢了，每 8 秒一条')
  })
})
