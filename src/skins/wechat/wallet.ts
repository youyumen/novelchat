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

/** 认得出的平台：网址主机名里有这段字，就叫这个名字、用这个颜色（颜色照真微信卡片的红绿蓝橙） */
const PROVIDERS: { match: string; name: string; color: string }[] = [
  { match: 'deepseek', name: 'DeepSeek', color: '#2f7fd0' },
  { match: 'moonshot', name: 'Kimi', color: '#15876b' },
  { match: 'aliyuncs', name: '通义', color: '#e0904a' },
  { match: 'bigmodel', name: '智谱', color: '#d6534f' },
  { match: 'siliconflow', name: '硅基流动', color: '#7d5bc6' },
  { match: 'openai', name: 'OpenAI', color: '#15876b' },
]
/** 认不出来的按网址挑一个 */
const OTHER_COLORS = ['#2f7fd0', '#15876b', '#d6534f', '#e0904a']

function hostOf(baseUrl: string): string | null {
  try {
    return new URL(baseUrl.trim()).hostname
  } catch {
    return null
  }
}

/** 卡片上的名字：认得出的平台用平台名，别家用网址里的主机名 */
export function cardName(baseUrl: string): string {
  const host = hostOf(baseUrl)
  if (host === null) return '银行卡'
  return PROVIDERS.find((p) => host.includes(p.match))?.name ?? host
}

/** 卡片颜色：认得出的平台固定一个颜色，别家按主机名挑 */
export function cardColor(baseUrl: string): string {
  const host = hostOf(baseUrl) ?? ''
  const known = PROVIDERS.find((p) => host.includes(p.match))
  if (known) return known.color
  let h = 0
  for (const ch of host) h = (h * 31 + ch.charCodeAt(0)) >>> 0
  return OTHER_COLORS[h % OTHER_COLORS.length]!
}

/** 卡号最后 4 位 = Key 的最后 4 位 */
export function keyTail(apiKey: string): string {
  return apiKey.trim().slice(-4)
}
