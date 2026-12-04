/** 定时用的时钟；测试里换成假的，不用真等 */
export interface Clock {
  now(): number
  /** ms 毫秒以后调 fn；返回取消的函数 */
  after(ms: number, fn: () => void): () => void
}

export const realClock: Clock = {
  now: () => Date.now(),
  after: (ms, fn) => {
    const timer = setTimeout(fn, ms)
    return () => clearTimeout(timer)
  },
}
