/** 消息速度（设计文档 6.6），所有书共用 */
export type SendSpeed = 'slow' | 'normal' | 'fast' | 'instant'

/** 从慢到快 */
export const SPEEDS: readonly SendSpeed[] = ['slow', 'normal', 'fast', 'instant']

/** "中"：每条 0.6 秒 + 每字 0.1 秒，最多 4 秒；"快"是一半，"慢"是两倍，"立刻"不等。具体数字试用时再调 */
export const BASE_MS = 600
export const PER_CHAR_MS = 100
export const MAX_MS = 4000

/** 发一条 chars 个字的消息之前等多久（毫秒），像真人打字 */
export function sendDelay(chars: number, speed: SendSpeed): number {
  if (speed === 'instant') return 0
  const normal = Math.min(MAX_MS, BASE_MS + PER_CHAR_MS * chars)
  if (speed === 'fast') return normal / 2
  if (speed === 'slow') return normal * 2
  return normal
}

/** 快一档（step = 1）或者慢一档（step = -1）；已经是最快或最慢就不变 */
export function shiftSpeed(speed: SendSpeed, step: 1 | -1): SendSpeed {
  const i = Math.min(SPEEDS.length - 1, Math.max(0, SPEEDS.indexOf(speed) + step))
  return SPEEDS[i]!
}
