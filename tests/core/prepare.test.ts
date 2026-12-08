import { describe, expect, it } from 'vitest'
import { ImportError } from '../../src/core/import/decode'
import { GROUP_NAMES, pickGroupName, prepareImport } from '../../src/core/import/prepare'

const bytesOf = (text: string) => new TextEncoder().encode(text)

describe('prepareImport', () => {
  it('解码、切章节，算出每章分几批', () => {
    const long = Array.from({ length: 10 }, () => '字'.repeat(499) + '。').join('\n')
    const { chapters, images } = prepareImport(bytesOf(`书名\n第一章 开始\n林晚推开门。\n第二章 很长\n${long}`))
    expect(images).toEqual([])
    expect(chapters.map((c) => [c.title, c.isPreface, c.batchCount])).toEqual([
      ['开头', true, 1],
      ['第一章 开始', false, 1],
      ['第二章 很长', false, 2],
    ])
  })

  it('只有标题没有正文，当成空文件', () => {
    const e = (() => {
      try {
        prepareImport(bytesOf('第一章\n第二章'))
      } catch (x) {
        return x
      }
    })()
    expect(e).toBeInstanceOf(ImportError)
    expect((e as ImportError).reason).toBe('empty')
  })
})

describe('pickGroupName', () => {
  it('从 12 个伪装群名里随机挑一个', () => {
    expect(GROUP_NAMES).toHaveLength(12)
    expect(pickGroupName(() => 0)).toBe('项目对接群')
    expect(pickGroupName(() => 0.9999)).toBe('相亲相爱一家人')
  })
})
