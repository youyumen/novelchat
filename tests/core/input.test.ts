import { describe, expect, it } from 'vitest'
import { headingLabel } from '../../src/core/import/chapters'
import { bookmarkText, parseInput, patText } from '../../src/core/read/input'

describe('parseInput', () => {
  it('整条正好是"继续""快点""慢点""停""停下"才是指令，首尾的空白不算', () => {
    expect(parseInput('继续')).toBe('continue')
    expect(parseInput(' 快点\n')).toBe('faster')
    expect(parseInput('慢点')).toBe('slower')
    expect(parseInput('停')).toBe('pause')
    expect(parseInput(' 停下 ')).toBe('pause')
  })

  it('其他都是感言；只有空白的不发', () => {
    expect(parseInput('继续读吧')).toBe('remark')
    expect(parseInput('快点更新啊')).toBe('remark')
    expect(parseInput('停！')).toBe('remark')
    expect(parseInput('停一下')).toBe('remark')
    expect(parseInput('@所有人 从第30章开始')).toBe('remark') // 打字跳章是第二版
    expect(parseInput('  ')).toBeNull()
  })

  it('"constructor"这类对象自带的名字也是感言', () => {
    for (const word of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
      expect(parseInput(word)).toBe('remark')
    }
  })
})

describe('headingLabel', () => {
  it('取出标题里"第X章""第X话""序章"这部分，去掉"正文"和空白', () => {
    expect(headingLabel('第一话　「难道是：异世界」')).toBe('第一话')
    expect(headingLabel('正文 第 3 章 夜谈')).toBe('第3章')
    expect(headingLabel('序章')).toBe('序章')
  })

  it('带卷号的标题：卷号加章号，每章的书签才不一样', () => {
    expect(headingLabel('第一卷 第一章 少年')).toBe('第一卷第一章')
    expect(headingLabel('第1卷第3章 夜谈')).toBe('第1卷第3章')
    expect(headingLabel('正文 第二卷 第五章 夜谈')).toBe('第二卷第五章')
  })

  it('只有卷号的标题还是卷号', () => {
    expect(headingLabel('第一卷 风起')).toBe('第一卷')
  })

  it('番外和外传带上后面的编号', () => {
    expect(headingLabel('番外一 xx')).toBe('番外一')
    expect(headingLabel('外传 2')).toBe('外传2')
  })

  it('番外和外传后面带章号的：连章号一起，每章的书签才不一样', () => {
    expect(headingLabel('番外 第一章 重逢')).toBe('番外第一章')
    expect(headingLabel('番外 第二章 再会')).toBe('番外第二章')
    expect(headingLabel('外传 第3话')).toBe('外传第3话')
    expect(headingLabel('番外一')).toBe('番外一')
  })

  it('不是这种标题就用整个标题', () => {
    expect(headingLabel('开头')).toBe('开头')
    expect(headingLabel('第 2 段')).toBe('第 2 段')
  })
})

describe('patText', () => {
  it('照真微信：拍别人名字带中文引号，拍自己是"我拍了拍自己"', () => {
    expect(patText('林晚')).toBe('我拍了拍“林晚”')
    expect(patText('某人')).toBe('我拍了拍“某人”')
    expect(patText(null)).toBe('我拍了拍自己')
  })
})

describe('bookmarkText', () => {
  it('跳章的书签消息', () => {
    expect(bookmarkText('第三十章 夜谈')).toBe('@所有人 从第三十章开始')
    expect(bookmarkText('第 2 段')).toBe('@所有人 从第 2 段开始')
    expect(bookmarkText('第一卷 第一章 少年')).toBe('@所有人 从第一卷第一章开始')
  })
})
