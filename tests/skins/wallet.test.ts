import { describe, expect, it } from 'vitest'
import type { UsageRow } from '../../src/db/schema'
import { BILL_COLORS, balanceParts, billColor, billTime, cardColor, cardName, groupByMonth, keyTail, tokensText } from '../../src/skins/wechat/wallet'

describe('钱包的显示格式（计划 7）', () => {
  it('余额：没查到过是 ¥0.00；人民币用 ¥，美元用 $', () => {
    expect(balanceParts(null)).toEqual({ symbol: '¥', amount: '0.00' })
    expect(balanceParts({ amount: '49.74', currency: 'CNY', at: 0 })).toEqual({ symbol: '¥', amount: '49.74' })
    expect(balanceParts({ amount: '2.5', currency: 'USD', at: 0 })).toEqual({ symbol: '$', amount: '2.50' })
  })

  it('token 数加千分位', () => {
    expect(tokensText(4218)).toBe('4,218')
    expect(tokensText(83412)).toBe('83,412')
    expect(tokensText(7)).toBe('7')
  })

  it('账单时间："12月5日 20:26"，分钟补零', () => {
    expect(billTime(new Date(2026, 11, 5, 20, 26).getTime())).toBe('12月5日 20:26')
    expect(billTime(new Date(2026, 0, 9, 8, 5).getTime())).toBe('1月9日 08:05')
  })

  it('按月分组：顺序不变，每月有标题和合计', () => {
    const row = (at: number, total: number): UsageRow =>
      ({ id: at, at, bookId: 'b', chapterId: 'c', groupName: '群', model: 'm', hit: 0, miss: 0, output: 0, total })
    const rows = [row(new Date(2026, 11, 5).getTime(), 10), row(new Date(2026, 11, 1).getTime(), 5), row(new Date(2026, 10, 27).getTime(), 3)]
    const months = groupByMonth(rows)
    expect(months.map((m) => [m.title, m.total, m.rows.length])).toEqual([
      ['2026年12月', 15, 2],
      ['2026年11月', 3, 1],
    ])
  })

  it('同一本书总是同一个颜色', () => {
    expect(billColor('book-1')).toBe(billColor('book-1'))
    expect(BILL_COLORS).toContain(billColor('book-2'))
  })

  it('卡片：认得出的平台用平台名，别家用网址；卡号是 Key 的最后 4 位', () => {
    expect(cardName('https://api.deepseek.com')).toBe('DeepSeek')
    expect(cardName('https://api.moonshot.cn/v1')).toBe('Kimi')
    expect(cardName('https://dashscope.aliyuncs.com/compatible-mode/v1')).toBe('通义')
    expect(cardName('https://api.example.com/v1')).toBe('api.example.com')
    expect(cardName('不是网址')).toBe('银行卡')
    expect(keyTail(' sk-abcd1234 ')).toBe('1234')
  })

  it('卡片颜色：同一个平台总是同一个颜色，网址不对也有颜色', () => {
    expect(cardColor('https://api.deepseek.com')).toBe(cardColor('https://api.deepseek.com/v1'))
    expect(cardColor('https://api.example.com/v1')).toBe(cardColor('https://api.example.com/v1'))
    expect(cardColor('不是网址')).toMatch(/^#[0-9a-f]{6}$/)
  })
})
