import { describe, expect, it } from 'vitest'
import { headingLabel } from '../../src/core/import/chapters'
import {
  bookmarkText,
  chapterNumber,
  commandHint,
  commandText,
  JUMP_EMPTY_REPLY,
  jumpMissingReply,
  parseInput,
  patText,
  PAUSE_REPLY,
  REDO_NOTHING_REPLY,
  redoUnprocessedReply,
} from '../../src/core/read/input'
import { DEFAULT_SPEED, INSTANT } from '../../src/core/read/speed'

describe('parseInput', () => {
  it('"@所有人"加继续、快点、慢点、停、停下才是指令；中间的空白可有可无，首尾的空白不算', () => {
    expect(parseInput('@所有人 继续')).toBe('continue')
    expect(parseInput(' @所有人 快点\n')).toBe('faster')
    expect(parseInput('@所有人慢点')).toBe('slower')
    expect(parseInput('@所有人\u3000停')).toBe('pause') // 全角空格
    expect(parseInput('@所有人\u2005停下')).toBe('pause') // 微信 @ 后面的窄空格
  })

  it('不带"@所有人"的都是感言，只发"继续""停"也是；只有空白的不发', () => {
    for (const word of ['继续', '快点', '慢点', '停', '停下', '继续读吧', '停！', '第30章']) {
      expect(parseInput(word)).toBe('remark')
    }
    expect(parseInput('@所有人 停一下')).toBe('remark')
    expect(parseInput('@所有人 快点吧')).toBe('remark')
    expect(parseInput('@所有人')).toBe('remark')
    expect(parseInput('  ')).toBeNull()
  })

  it('"@所有人"加第几章是跳章：从、第、章、开始可有可无，阿拉伯数字、全角数字、中文数字都认', () => {
    expect(parseInput('@所有人 30')).toEqual({ jump: 30 })
    expect(parseInput('@所有人 第30章')).toEqual({ jump: 30 })
    expect(parseInput('@所有人 三十')).toEqual({ jump: 30 })
    expect(parseInput('@所有人 从第3话开始')).toEqual({ jump: 3 })
    expect(parseInput('@所有人 第 3 段')).toEqual({ jump: 3 })
    expect(parseInput('@所有人 ３０')).toEqual({ jump: 30 })
    expect(parseInput('@所有人 从第一百零五回开始')).toEqual({ jump: 105 })
  })

  it('像跳章但没填数字是 { jump: null }；"第三卷"这样的不是跳章', () => {
    expect(parseInput('@所有人 从第章开始')).toEqual({ jump: null })
    expect(parseInput('@所有人 第章')).toEqual({ jump: null })
    expect(parseInput('@所有人 第三卷')).toBe('remark')
  })

  it('"@所有人 重来"是重来；加第几章是整章重来，章节号写法和跳章一样（2026-12-13）', () => {
    expect(parseInput('@所有人 重来')).toBe('redo')
    expect(parseInput(' @所有人重来 ')).toBe('redo')
    expect(parseInput('@所有人 第3章重来')).toEqual({ redo: 3 })
    expect(parseInput('@所有人 第三话 重来')).toEqual({ redo: 3 })
    expect(parseInput('@所有人 １２重来')).toEqual({ redo: 12 })
    expect(parseInput('@所有人 二十章重来')).toEqual({ redo: 20 })
    expect(parseInput('@所有人 第章重来')).toEqual({ redo: null })
    expect(parseInput('@所有人 第重来')).toEqual({ redo: null })
  })

  it('不带"@所有人"、后面还有别的字的"重来"是感言', () => {
    expect(parseInput('重来')).toBe('remark')
    expect(parseInput('第3章重来')).toBe('remark')
    expect(parseInput('@所有人 重来吧')).toBe('remark')
    expect(parseInput('@所有人 从第3章重来')).toBe('remark')
    expect(parseInput('@所有人 第3章开始重来')).toBe('remark')
  })

  it('"constructor"这类对象自带的名字也是感言', () => {
    for (const word of ['constructor', 'toString', 'valueOf', 'hasOwnProperty', '__proto__']) {
      expect(parseInput(word)).toBe('remark')
      expect(parseInput(`@所有人 ${word}`)).toBe('remark')
    }
  })
})

describe('chapterNumber', () => {
  it('阿拉伯数字、全角数字', () => {
    expect(chapterNumber('30')).toBe(30)
    expect(chapterNumber('０３０')).toBe(30)
  })

  it('中文数字：带十百千的按位算（"一百一"是 110），不带的按位读', () => {
    expect(chapterNumber('三十')).toBe(30)
    expect(chapterNumber('十一')).toBe(11)
    expect(chapterNumber('两')).toBe(2)
    expect(chapterNumber('一百零五')).toBe(105)
    expect(chapterNumber('两千三百')).toBe(2300)
    expect(chapterNumber('三零')).toBe(30)
    expect(chapterNumber('零')).toBe(0)
    expect(chapterNumber('一千零十')).toBe(1010)
    expect(chapterNumber('两千零十五')).toBe(2015)
    expect(chapterNumber('一千〇十')).toBe(1010)
    expect(chapterNumber('一千零一')).toBe(1001)
    expect(chapterNumber('一千零五十')).toBe(1050)
    expect(chapterNumber('一百一')).toBe(110)
    expect(chapterNumber('两千三')).toBe(2300)
    expect(chapterNumber('二百五')).toBe(250)
  })

  it('认不出是 null', () => {
    expect(chapterNumber('')).toBeNull()
    expect(chapterNumber('三卷')).toBeNull()
    expect(chapterNumber('3a')).toBeNull()
  })
})

describe('小助手的话', () => {
  it('停、跳章没填数字、没有这一章', () => {
    expect(PAUSE_REPLY).toBe('好的，先停下。要接着发，打 @ 选“继续”')
    expect(JUMP_EMPTY_REPLY).toBe('填上第几章再发')
    expect(jumpMissingReply(99, 30)).toBe('没有第 99 章，这本书一共 30 章')
  })

  it('重来没有能重做的、第N章还没处理', () => {
    expect(REDO_NOTHING_REPLY).toBe('后面还没有处理好的，不用重来')
    expect(redoUnprocessedReply(5)).toBe('第 5 章还没处理，不用重来')
  })
})

describe('选择指令', () => {
  it('点了填进输入框的字，发出去就是这条指令；跳章的光标在"第"后面', () => {
    for (const command of ['continue', 'faster', 'slower', 'pause', 'redo'] as const) {
      const { text, caret } = commandText(command)
      expect(parseInput(text)).toBe(command)
      expect(caret).toBe(text.length)
    }
    expect(commandText('faster').text).toBe('@所有人 快点')
    expect(commandText('pause').text).toBe('@所有人 停')
    expect(commandText('jump')).toEqual({ text: '@所有人 从第章开始', caret: 7 })
    expect(parseInput(commandText('jump').text)).toEqual({ jump: null })
    expect(commandText('redo').text).toBe('@所有人 重来')
    expect(commandText('redoChapter')).toEqual({ text: '@所有人 第章重来', caret: 6 })
    expect(parseInput(commandText('redoChapter').text)).toEqual({ redo: null })
  })

  it('灰字按打开那一刻的速度和停没停写', () => {
    expect(commandHint('continue', DEFAULT_SPEED, false)).toBe('马上发后面的')
    expect(commandHint('continue', DEFAULT_SPEED, true)).toBe('接着发')
    expect(commandHint('faster', DEFAULT_SPEED, false)).toBe('现在每 3 秒一条，改成 2.5 秒')
    expect(commandHint('faster', 12, false)).toBe('现在每 0.5 秒一条，改成有就马上发')
    expect(commandHint('faster', INSTANT, false)).toBe('已经最快了')
    expect(commandHint('slower', DEFAULT_SPEED, false)).toBe('现在每 3 秒一条，改成 3.5 秒')
    expect(commandHint('slower', INSTANT, false)).toBe('现在有就马上发，改成 0.5 秒')
    expect(commandHint('slower', 0, false)).toBe('已经最慢了')
    expect(commandHint('pause', DEFAULT_SPEED, false)).toBe('选“继续”再接着发')
    expect(commandHint('pause', DEFAULT_SPEED, true)).toBe('已经停着了')
    expect(commandHint('jump', DEFAULT_SPEED, true)).toBe('填上第几章再发')
    expect(commandHint('redo', DEFAULT_SPEED, false)).toBe('后面还没发的重新处理')
    expect(commandHint('redoChapter', DEFAULT_SPEED, true)).toBe('整章重新处理，好了换上')
  })
})

describe('headingLabel', () => {
  it('取出标题里"第X章""第X话""序章"这部分，去掉"正文"和空白', () => {
    expect(headingLabel('第一话\u3000「难道是：异世界」')).toBe('第一话')
    expect(headingLabel('正文 第 3 章 夜谈')).toBe('第3章')
    expect(headingLabel('序章')).toBe('序章')
  })

  it('带卷号的标题：卷号加章号，每章的书签才不一样', () => {
    expect(headingLabel('第一卷 第一章 少年')).toBe('第一卷第一章')
    expect(headingLabel('第1卷第3章 夜谈')).toBe('第1卷第3章')
    expect(headingLabel('正文 第二卷 第五章 夜谈')).toBe('第二卷第五章')
  })

  it('繁体：卷后面找"第X話""第X節"；外傳也带上卷里的章号', () => {
    expect(headingLabel('第一卷 第三話 夜談')).toBe('第一卷第三話')
    expect(headingLabel('第二部 第五節')).toBe('第二部第五節')
    expect(headingLabel('外傳 第一章 母親')).toBe('外傳第一章')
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
