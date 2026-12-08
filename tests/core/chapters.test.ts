import { describe, expect, it } from 'vitest'
import { splitChapters } from '../../src/core/import/chapters'

describe('splitChapters', () => {
  it('认出各种章节标题；第一个标题之前的文字成为"开头"', () => {
    const text = ['书名：测试', '作者：某某', '第一章 初遇', '林晚推开门。', '第2章', '陈默来了。', '第十二回 夜谈', '两人聊到天亮。', '番外 一', '后来。', '后记', '完。'].join('\n')
    const chapters = splitChapters(text)
    expect(chapters.map((c) => c.title)).toEqual(['开头', '第一章 初遇', '第2章', '第十二回 夜谈', '番外 一', '后记'])
    expect(chapters[0]).toEqual({ index: 0, title: '开头', text: '书名：测试\n作者：某某', isPreface: true })
    expect(chapters[1]).toEqual({ index: 1, title: '第一章 初遇', text: '林晚推开门。', isPreface: false })
  })

  it('繁体写法也是标题：第X話、第X節、外傳、後記、尾聲、兩、萬', () => {
    const text = ['第一話　初遇', '甲。', '第兩節', '乙。', '第一萬章', '丙。', '外傳　母親', '丁。', '尾聲', '戊。', '後記', '己。'].join('\n')
    expect(splitChapters(text).map((c) => c.title)).toEqual(['第一話　初遇', '第兩節', '第一萬章', '外傳　母親', '尾聲', '後記'])
  })

  it('"第X话"和"外传"也是标题', () => {
    const chapters = splitChapters('第一话　「难道是：异世界」\n甲。\n第十一话 离别\n乙。\n外传　「母亲」\n丙。')
    expect(chapters.map((c) => c.title)).toEqual(['第一话　「难道是：异世界」', '第十一话 离别', '外传　「母亲」'])
  })

  it('目录：开头后面的标题后来又出现一次，算目录；目录下面的短文字（题词）并进"开头"', () => {
    const text = ['书名', '第一话 初遇', '第二话　离别', '眼前是悬崖。', '第一话　初遇', '甲。', '第二话 离别', '乙。'].join('\n')
    expect(splitChapters(text).map((c) => [c.index, c.title, c.text, c.isPreface])).toEqual([
      [0, '开头', '书名\n眼前是悬崖。', true],
      [1, '第一话　初遇', '甲。', false],
      [2, '第二话 离别', '乙。', false],
    ])
  })

  it('标题重复、但下面的文字很长（分卷以后章节号从头数），不算目录', () => {
    const body = '字'.repeat(600)
    expect(splitChapters(['第一章 初遇', body, '第一章 初遇', '乙。'].join('\n')).map((c) => c.title)).toEqual(['第一章 初遇', '第一章 初遇'])
  })

  it('序章、楔子、引子、尾声也是标题；没有开头时第一章的 index 是 0', () => {
    const chapters = splitChapters('序章\n甲。\n楔子\n乙。\n引子\n丙。\n尾声\n丁。')
    expect(chapters.map((c) => [c.index, c.title])).toEqual([[0, '序章'], [1, '楔子'], [2, '引子'], [3, '尾声']])
  })

  it('去掉行首行尾的空白（包括全角空格），空行不算段落', () => {
    const chapters = splitChapters('第一章\n　　林晚推开门。  \n\n\n  陈默来了。')
    expect(chapters[0]!.text).toBe('林晚推开门。\n陈默来了。')
  })

  it('超过 30 字的行不当成标题', () => {
    const body = '第三回合他终于赢了，全场都在欢呼，林晚站起来拼命鼓掌，嗓子都喊哑了。'
    const chapters = splitChapters(`第一章\n${body}`)
    expect(chapters).toHaveLength(1)
    expect(chapters[0]!.text).toBe(body)
  })

  it('没有正文的标题跳过', () => {
    expect(splitChapters('第一卷 风起\n第一章 初遇\n正文。').map((c) => c.title)).toEqual(['第一章 初遇'])
  })

  it('一个标题都没有时，按段落凑够 5000 字分一段', () => {
    const para = '字'.repeat(1000)
    const chapters = splitChapters(Array.from({ length: 12 }, () => para).join('\n'))
    expect(chapters.map((c) => c.title)).toEqual(['第 1 段', '第 2 段', '第 3 段'])
    expect(chapters[0]!.text.split('\n')).toHaveLength(5)
    expect(chapters[2]!.text.split('\n')).toHaveLength(2)
    expect(chapters.every((c) => !c.isPreface)).toBe(true)
  })

  it('标题前面可以有"正文"，"第"和"章"两边可以有空格', () => {
    const chapters = splitChapters('正文 第一章 初遇\n甲。\n第 2 章\n乙。\n正文第3章 夜\n丙。')
    expect(chapters.map((c) => c.title)).toEqual(['正文 第一章 初遇', '第 2 章', '正文第3章 夜'])
  })

  it('"开头"超过 5000 字时多半是没认出标题的正文，按段切开照常发', () => {
    const para = '字'.repeat(1000)
    const text = [...Array.from({ length: 6 }, () => para), '后记', '完。'].join('\n')
    const chapters = splitChapters(text)
    expect(chapters.map((c) => [c.index, c.title, c.isPreface])).toEqual([
      [0, '第 1 段', false],
      [1, '第 2 段', false],
      [2, '后记', false],
    ])
  })
})
