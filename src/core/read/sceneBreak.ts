import { MINUTE, pseudoRandom } from './fakeTime'

/**
 * 换场景的分隔行（设计文档第 5 节）："★　★　★""***""……"这类：
 * 去掉空白以后不是空的，而且只有标点和符号（没有汉字、字母、数字）。
 */
export function isSceneBreak(text: string): boolean {
  const t = text.replace(/\s/gu, '')
  return t.length > 0 && /^[\p{P}\p{S}]+$/u.test(t)
}

/**
 * 一章里几个换场景的行各显示什么时间（设计文档第 5 节）：从这一章的时间往后，每个比前一个晚 10 到 40 分钟（伪随机，整分钟），
 * 不超过下一章的时间前 1 分钟；nextChapterTime 是 undefined（最后一章）就不设上限。
 * 同样的参数每次一样；count 变大时，前面那几个不变。
 */
export function gapTimes(chapterTime: number, nextChapterTime: number | undefined, count: number, seed: number): number[] {
  const times: number[] = []
  let t = chapterTime
  for (let i = 0; i < count; i++) {
    t += (10 + Math.floor(pseudoRandom(seed, i) * 31)) * MINUTE
    if (nextChapterTime !== undefined) t = Math.min(t, nextChapterTime - MINUTE)
    times.push(t)
  }
  return times
}
