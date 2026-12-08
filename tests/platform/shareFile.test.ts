import { describe, expect, it } from 'vitest'
import { byteChunks, toBase64 } from '../../src/platform/shareFile'

describe('byteChunks（计划 10、12）', () => {
  it('按字节数切，拼回去和原来一样', () => {
    const data = new Uint8Array([1, 2, 3, 4, 5, 6, 7])
    expect(byteChunks(data, 3).map((c) => [...c])).toEqual([[1, 2, 3], [4, 5, 6], [7]])
    expect(byteChunks(new Uint8Array(0), 3)).toEqual([])
    expect(byteChunks(new Uint8Array([1, 2, 3]), 3).map((c) => [...c])).toEqual([[1, 2, 3]])
  })
})

describe('toBase64', () => {
  it('和标准写法一样，超过一次转换的长度也对', () => {
    expect(toBase64(new TextEncoder().encode('工作台'))).toBe(Buffer.from('工作台').toString('base64'))
    const big = Uint8Array.from({ length: 100_000 }, (_, i) => (i * 7) % 256)
    expect(toBase64(big)).toBe(Buffer.from(big).toString('base64'))
    expect(toBase64(new Uint8Array(0))).toBe('')
  })
})
