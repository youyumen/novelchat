import { describe, expect, it } from 'vitest'
import { headingLabel } from '../../src/core/import/chapters'
import { bookmarkText, parseInput } from '../../src/core/read/input'

describe('parseInput', () => {
  it('整条正好是"继续""快点""慢点"才是指令，首尾的空白不算', () => {
    expect(parseInput('继续')).toBe('continue')
    expect(parseInput(' 快点\n')).toBe('faster')
    expect(parseInput('慢点')).toBe('slower')
  })

  it('其他都是感言；只有空白的不发', () => {
    expect(parseInput('继续读吧')).toBe('remark')
    expect(parseInput('快点更新啊')).toBe('remark')
    expect(parseInput('@所有人 从第30章开始')).toBe('remark') // 打字跳章是第二版
    expect(parseInput('  ')).toBeNull()
  })
})

describe('headingLabel', () => {
  it('取出标题里"第X章""第X话""序章"这部分，去掉"正文"和空白', () => {
    expect(headingLabel('第一话　「难道是：异世界」')).toBe('第一话')
    expect(headingLabel('正文 第 3 章 夜谈')).toBe('第3章')
    expect(headingLabel('序章')).toBe('序章')
  })

  it('不是这种标题就用整个标题', () => {
    expect(headingLabel('开头')).toBe('开头')
    expect(headingLabel('第 2 段')).toBe('第 2 段')
  })
})

describe('bookmarkText', () => {
  it('跳章的书签消息', () => {
    expect(bookmarkText('第三十章 夜谈')).toBe('@所有人 从第三十章开始')
    expect(bookmarkText('第 2 段')).toBe('@所有人 从第 2 段开始')
  })
})
