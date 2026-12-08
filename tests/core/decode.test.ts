import { describe, expect, it } from 'vitest'
import { decodeText, ImportError, MAX_FILE_BYTES, OBJECT_MARK } from '../../src/core/import/decode'

const bytes = (...b: number[]) => new Uint8Array(b)

describe('decodeText', () => {
  it('UTF-8', () => {
    expect(decodeText(new TextEncoder().encode('你好'))).toEqual({ text: '你好', encoding: 'utf-8' })
  })

  it('带 BOM 的 UTF-8，BOM 不进正文', () => {
    expect(decodeText(bytes(0xef, 0xbb, 0xbf, ...new TextEncoder().encode('你好')))).toEqual({ text: '你好', encoding: 'utf-8' })
  })

  it('不是合法 UTF-8 时按 GBK', () => {
    // "你好" 的 GBK 编码
    expect(decodeText(bytes(0xc4, 0xe3, 0xba, 0xc3))).toEqual({ text: '你好', encoding: 'gbk' })
  })

  it('UTF-8 文件只坏了个别字节（比如最后一个字被截断）还按 UTF-8 读', () => {
    const text = '林晚推开门。'.repeat(200)
    const bytes = new TextEncoder().encode(text + '陈')
    const r = decodeText(bytes.subarray(0, bytes.length - 1))
    expect(r.encoding).toBe('utf-8')
    expect(r.text.startsWith(text)).toBe(true)
  })

  it('很短的 UTF-8 文件最后一个字被截断，也按 UTF-8 读', () => {
    const bytes = new TextEncoder().encode('林晚推开门。陈')
    const r = decodeText(bytes.subarray(0, bytes.length - 1))
    expect(r.encoding).toBe('utf-8')
    expect(r.text.startsWith('林晚推开门。')).toBe(true)
  })

  it('带 BOM 的 UTF-16（小端、大端）', () => {
    expect(decodeText(bytes(0xff, 0xfe, 0x60, 0x4f, 0x7d, 0x59))).toEqual({ text: '你好', encoding: 'utf-16le' })
    expect(decodeText(bytes(0xfe, 0xff, 0x4f, 0x60, 0x59, 0x7d))).toEqual({ text: '你好', encoding: 'utf-16be' })
  })

  it('换行统一成 \\n', () => {
    expect(decodeText(new TextEncoder().encode('甲\r\n乙\r丙')).text).toBe('甲\n乙\n丙')
  })

  it('超过 20MB 不导入', () => {
    expect(() => decodeText(new Uint8Array(MAX_FILE_BYTES + 1))).toThrow(ImportError)
    try {
      decodeText(new Uint8Array(MAX_FILE_BYTES + 1))
    } catch (e) {
      expect((e as ImportError).reason).toBe('tooLarge')
    }
  })

  it('空文件、只有空白的文件不导入', () => {
    expect(() => decodeText(new Uint8Array())).toThrow('文件是空的')
    expect(() => decodeText(new TextEncoder().encode(' \n　\n'))).toThrow('文件是空的')
  })

  // 他說：「這是我們的故事，從這裡開始。」
  const BIG5 = [0xa5, 0x4c, 0xbb, 0xa1, 0xa1, 0x47, 0xa1, 0x75, 0xb3, 0x6f, 0xac, 0x4f, 0xa7, 0xda, 0xad, 0xcc, 0xaa, 0xba, 0xac, 0x47, 0xa8, 0xc6, 0xa1, 0x41, 0xb1, 0x71, 0xb3, 0x6f, 0xb8, 0xcc, 0xb6, 0x7d, 0xa9, 0x6c, 0xa1, 0x43, 0xa1, 0x76]
  // 同一句繁体存成 GBK
  const GBK_TRAD = [0xcb, 0xfb, 0xd5, 0x66, 0xa3, 0xba, 0xa1, 0xb8, 0xdf, 0x40, 0xca, 0xc7, 0xce, 0xd2, 0x82, 0x83, 0xb5, 0xc4, 0xb9, 0xca, 0xca, 0xc2, 0xa3, 0xac, 0x8f, 0xc4, 0xdf, 0x40, 0xd1, 0x65, 0xe9, 0x5f, 0xca, 0xbc, 0xa1, 0xa3, 0xa1, 0xb9]
  // 他说：“这是我们的故事，从这里开始。”
  const GBK_SIMP = [0xcb, 0xfb, 0xcb, 0xb5, 0xa3, 0xba, 0xa1, 0xb0, 0xd5, 0xe2, 0xca, 0xc7, 0xce, 0xd2, 0xc3, 0xc7, 0xb5, 0xc4, 0xb9, 0xca, 0xca, 0xc2, 0xa3, 0xac, 0xb4, 0xd3, 0xd5, 0xe2, 0xc0, 0xef, 0xbf, 0xaa, 0xca, 0xbc, 0xa1, 0xa3, 0xa1, 0xb1]

  it('Big5 的繁体文件按 Big5 读，不会读成乱码', () => {
    expect(decodeText(bytes(...BIG5))).toEqual({ text: '他說：「這是我們的故事，從這裡開始。」', encoding: 'big5' })
  })

  it('存成 GBK 的繁体、简体都还是 GBK', () => {
    expect(decodeText(bytes(...GBK_TRAD))).toEqual({ text: '他說：「這是我們的故事，從這裡開始。」', encoding: 'gbk' })
    expect(decodeText(bytes(...GBK_SIMP))).toEqual({ text: '他说：“这是我们的故事，从这里开始。”', encoding: 'gbk' })
  })

  it('U+FFFC（插图占位用）从正文里去掉', () => {
    expect(OBJECT_MARK.charCodeAt(0)).toBe(0xfffc)
    expect(decodeText(new TextEncoder().encode(`甲${OBJECT_MARK}3乙`)).text).toBe('甲3乙')
  })

  it('不是文本文件（含 0 字节）不导入', () => {
    expect(() => decodeText(bytes(0x50, 0x4b, 0x00, 0x03))).toThrow('不是文本文件')
  })
})
