/**
 * 消息速度（设计文档 6.6）：档位编号，所有书共用。0–12 是每条等几秒（SPEED_SECONDS），13 是"立刻"（不等）。
 * 每条等多久只看档位，不看字数（2026-12-08 起）
 */
export type SendSpeed = number

/** 每档等几秒，从慢到快；"立刻"不在这里，排在最后 */
export const SPEED_SECONDS: readonly number[] = [8, 6.5, 5.5, 4.5, 4, 3.5, 3, 2.5, 2, 1.6, 1.3, 1, 0.5]
/** "立刻"：生成好直接全部显示 */
export const INSTANT: SendSpeed = SPEED_SECONDS.length
/** 默认 3 秒一条 */
export const DEFAULT_SPEED: SendSpeed = 6

/** 2026-12-08 以前存的速度：慢、中、快、立刻换成 5.5 秒、3 秒、1.3 秒、立刻 */
const OLD_SPEEDS: Readonly<Record<string, SendSpeed>> = { slow: 2, normal: 6, fast: 10, instant: INSTANT }

/** 存着的速度换成档位：以前的文字换成对应的档位，不认识的用默认 */
export function normalizeSpeed(saved: unknown): SendSpeed {
  if (typeof saved === 'number' && Number.isInteger(saved) && saved >= 0 && saved <= INSTANT) return saved
  if (typeof saved === 'string' && Object.hasOwn(OLD_SPEEDS, saved)) return OLD_SPEEDS[saved]!
  return DEFAULT_SPEED
}

/** 发下一条之前等多久（毫秒）；"立刻"不等 */
export function sendDelay(speed: SendSpeed): number {
  return speed >= INSTANT ? 0 : SPEED_SECONDS[speed]! * 1000
}

/** 快一档（step = 1）或者慢一档（step = -1）；已经是最快或最慢就不变 */
export function shiftSpeed(speed: SendSpeed, step: 1 | -1): SendSpeed {
  return Math.min(INSTANT, Math.max(0, speed + step))
}

/** 发"@所有人 快点""@所有人 慢点"以后小助手回的话（需求 READ-23）：before 是原来的档位，after 是换好的 */
export function speedReply(before: SendSpeed, after: SendSpeed, step: 1 | -1): string {
  if (after === before) return step === 1 ? '已经最快了' : `已经最慢了，每 ${SPEED_SECONDS[0]} 秒一条`
  if (after === INSTANT) return '收到，现在有就马上发'
  return `收到，现在每 ${SPEED_SECONDS[after]} 秒一条`
}
