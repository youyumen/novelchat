import type { BalanceInfo, UsageRow } from '../../db/schema'

/** 钱包几页的显示格式（计划 7） */

/** 余额分成符号和数字（零钱页两个字号不一样）；没查到过显示 ¥0.00 */
export function balanceParts(b: BalanceInfo | null): { symbol: string; amount: string } {
  if (!b) return { symbol: '¥', amount: '0.00' }
  const n = Number(b.amount)
  const amount = Number.isFinite(n) ? n.toFixed(2) : b.amount
  return { symbol: b.currency === 'USD' ? '$' : '¥', amount }
}

export function balanceText(b: BalanceInfo | null): string {
  const { symbol, amount } = balanceParts(b)
  return symbol + amount
}

/** 4218 → "4,218" */
export function tokensText(n: number): string {
  return Math.round(n).toLocaleString('en-US')
}

/** 账单里的时间，和真账单一样："12月5日 20:26" */
export function billTime(at: number): string {
  const d = new Date(at)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${d.getMonth() + 1}月${d.getDate()}日 ${hh}:${mm}`
}

export interface BillMonth {
  key: string
  title: string
  total: number
  rows: UsageRow[]
}

/** 按月分组（rows 已经是新的在前），每月合计 token */
export function groupByMonth(rows: UsageRow[]): BillMonth[] {
  const months: BillMonth[] = []
  for (const r of rows) {
    const d = new Date(r.at)
    const key = `${d.getFullYear()}-${d.getMonth() + 1}`
    let m = months[months.length - 1]
    if (!m || m.key !== key) {
      m = { key, title: `${d.getFullYear()}年${d.getMonth() + 1}月`, total: 0, rows: [] }
      months.push(m)
    }
    m.total += r.total
    m.rows.push(r)
  }
  return months
}

/** 账单每行左边圆形图标的颜色，按书挑 */
export const BILL_COLORS = ['#07c160', '#fa9d3b', '#2782d7', '#fa5151', '#8e5fd1', '#10aeff']

export function billColor(bookId: string): string {
  let h = 0
  for (const ch of bookId) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return BILL_COLORS[h % BILL_COLORS.length]!
}

/** 卡片上的名字：DeepSeek 的地址叫 DeepSeek，别家用网址里的主机名 */
export function cardName(baseUrl: string): string {
  try {
    const host = new URL(baseUrl.trim()).hostname
    return host.includes('deepseek') ? 'DeepSeek' : host
  } catch {
    return '银行卡'
  }
}

/** 卡号最后 4 位 = Key 的最后 4 位 */
export function keyTail(apiKey: string): string {
  return apiKey.trim().slice(-4)
}
