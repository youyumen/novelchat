import { describe, expect, it } from 'vitest'
import { decodeText, ImportError, MAX_FILE_BYTES } from '../../src/core/import/decode'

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

  it('不是文本文件（含 0 字节）不导入', () => {
    expect(() => decodeText(bytes(0x50, 0x4b, 0x00, 0x03))).toThrow('不是文本文件')
  })
})
