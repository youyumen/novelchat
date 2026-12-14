import { describe, expect, it } from 'vitest'
import { bubbleText, formatFileSize, formatMonthLabel, highlightParts } from '../../src/core/read/display'

describe('bubbleText', () => {
  it('旁白、对白、你的消息照原样', () => {
    expect(bubbleText({ kind: 'narration', text: '夜深了。' })).toBe('夜深了。')
    expect(bubbleText({ kind: 'dialogue', text: '你好。' })).toBe('你好。')
    expect(bubbleText({ kind: 'mine', text: '继续' })).toBe('继续')
  })

  it('括号消息整条放进括号，去掉末尾的句号', () => {
    expect(bubbleText({ kind: 'action', text: '叹了口气，没再说话。' })).toBe('（叹了口气，没再说话）')
    expect(bubbleText({ kind: 'action', text: '比了个“OK”的手势' })).toBe('（比了个“OK”的手势）')
  })

  it('原文已经带括号的不再加一层', () => {
    expect(bubbleText({ kind: 'action', text: '（笑了笑。）' })).toBe('（笑了笑）')
    expect(bubbleText({ kind: 'action', text: '(笑了笑)' })).toBe('（笑了笑）')
  })

  it('对白后面带动作写成"对白（动作）"', () => {
    expect(bubbleText({ kind: 'dialogue', text: '天黑了。', action: '看了看表。' })).toBe('天黑了。（看了看表）')
    expect(bubbleText({ kind: 'dialogue', text: '走吧', action: '' })).toBe('走吧')
  })
})

describe('formatFileSize', () => {
  it('照微信文件列表写：B、KB、MB，一位小数，末尾的 .0 去掉', () => {
    expect(formatFileSize(512)).toBe('512B')
    expect(formatFileSize(1024)).toBe('1KB')
    expect(formatFileSize(293_376)).toBe('286.5KB')
    expect(formatFileSize(1024 * 1024)).toBe('1MB')
    expect(formatFileSize(1_258_291)).toBe('1.2MB')
  })
})

describe('formatMonthLabel', () => {
  const now = new Date(2026, 11, 5, 9, 0).getTime()
  it('同年同月是"这个月"，否则写年月', () => {
    expect(formatMonthLabel(new Date(2026, 11, 1, 8, 0).getTime(), now)).toBe('这个月')
    expect(formatMonthLabel(new Date(2026, 10, 30, 8, 0).getTime(), now)).toBe('2026年11月')
    expect(formatMonthLabel(new Date(2025, 11, 5, 8, 0).getTime(), now)).toBe('2025年12月')
  })
})

describe('highlightParts', () => {
  it('关键字每出现一次标一段，英文不分大小写、标原文的写法', () => {
    expect(highlightParts('你好，Hello 你好', '你好')).toEqual([
      { text: '你好', hit: true },
      { text: '，Hello ', hit: false },
      { text: '你好', hit: true },
    ])
    expect(highlightParts('Say HELLO', ' hello ')).toEqual([
      { text: 'Say ', hit: false },
      { text: 'HELLO', hit: true },
    ])
  })

  it('没有关键字、关键字是空的：整段不标', () => {
    expect(highlightParts('夜深了', '雨')).toEqual([{ text: '夜深了', hit: false }])
    expect(highlightParts('夜深了', '')).toEqual([{ text: '夜深了', hit: false }])
  })
})
