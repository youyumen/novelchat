export const MINUTE = 60_000
export const HOUR = 60 * MINUTE

/** 0 到 1 之间的伪随机数：同样的 seed 和 i 每次都一样 */
export function pseudoRandom(seed: number, i: number): number {
  let t = (seed + Math.imul(i + 1, 0x9e3779b9)) >>> 0
  t = Math.imul(t ^ (t >>> 15), t | 1)
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

/**
 * 每章分隔条上的时间（设计文档第 5 节），和 chapters 一一对应：这一章第一条消息发进群的真实时间 sentAt。
 * 没记 sentAt 的章节（1.0.8 以前进群的）：从下面一章的时间往前倒推 1 到 3 小时（伪随机，整分钟，按 seed 和章节 index）；
 * 下面没有章节了就是 latest。同样的参数每次一样。
 * chapters：要显示的章节，按 index 排好
 */
export function chapterTimes(chapters: readonly { index: number; sentAt?: number }[], latest: number, seed: number): number[] {
  const times = new Array<number>(chapters.length)
  let next = latest
  for (let i = chapters.length - 1; i >= 0; i--) {
    const { index, sentAt } = chapters[i]!
    if (sentAt !== undefined) next = sentAt
    else if (i < chapters.length - 1) next = Math.floor(next / MINUTE) * MINUTE - HOUR - Math.floor(pseudoRandom(seed, index) * 120) * MINUTE
    times[i] = next
  }
  return times
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']
const SHORT_WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const pad = (n: number) => String(n).padStart(2, '0')
const dayStart = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()

/** 安卓微信的 12 小时制："上午09:25"、"下午12:30"；hourPad = false 时小时不补零（"上午8:05"） */
function clock12(d: Date, hourPad: boolean): string {
  const h = d.getHours() % 12 === 0 ? 12 : d.getHours() % 12
  return `${d.getHours() < 12 ? '上午' : '下午'}${hourPad ? pad(h) : h}:${pad(d.getMinutes())}`
}

/**
 * 群聊里的时间，照安卓微信的截图，相对现在：今天"下午09:30"、"昨天 下午09:30"、一周内"星期二 下午09:30"、
 * 今年"11月3日 下午09:30"、更早"2025年11月3日 下午09:30"
 */
export function formatChatTime(time: number, now: number): string {
  const d = new Date(time)
  const today = new Date(now)
  const hm = clock12(d, true)
  const days = Math.round((dayStart(today) - dayStart(d)) / (24 * HOUR)) // 夏令时那天不是整 24 小时，四舍五入
  if (days <= 0) return hm
  if (days === 1) return `昨天 ${hm}`
  if (days < 7) return `${WEEKDAYS[d.getDay()]} ${hm}`
  const md = `${d.getMonth() + 1}月${d.getDate()}日 ${hm}`
  return d.getFullYear() === today.getFullYear() ? md : `${d.getFullYear()}年${md}`
}

/** 聊天列表右上角的时间，照安卓微信 8.0.51 的截图：今天"上午8:05"、昨天"昨天"、一周内"周四"、今年"8月31日"、更早"2023年12月14日" */
export function formatListTime(time: number, now: number): string {
  const d = new Date(time)
  const today = new Date(now)
  const days = Math.round((dayStart(today) - dayStart(d)) / (24 * HOUR))
  if (days <= 0) return clock12(d, false)
  if (days === 1) return '昨天'
  if (days < 7) return SHORT_WEEKDAYS[d.getDay()]!
  const md = `${d.getMonth() + 1}月${d.getDate()}日`
  return d.getFullYear() === today.getFullYear() ? md : `${d.getFullYear()}年${md}`
}
