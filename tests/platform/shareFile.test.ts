import { describe, expect, it } from 'vitest'
import { chunks } from '../../src/platform/shareFile'

describe('chunks（计划 10）', () => {
  it('按长度切，拼回去和原来一样', () => {
    expect(chunks('abcdefg', 3)).toEqual(['abc', 'def', 'g'])
    expect(chunks('', 3)).toEqual([])
    expect(chunks('abc', 3)).toEqual(['abc'])
  })

  it('不把 emoji 切成两半', () => {
    const text = 'ab😀cd' // 😀 占两个字符
    const parts = chunks(text, 3)
    expect(parts).toEqual(['ab', '😀c', 'd'])
    expect(parts.join('')).toBe(text)
  })
})
