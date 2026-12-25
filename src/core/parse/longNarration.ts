/** 一条消息超过这个字数就拆（需求 REC-04） */
export const MAX_NARRATION = 80

/** 一句话说完的标点。半角句号可能是小数点、缩写，前面是汉字才算 */
const isEnd = (text: string, i: number): boolean => {
  const ch = text.charAt(i)
  return '。！？!?｡'.includes(ch) || (ch === '.' && /\p{Script=Han}/u.test(text.charAt(i - 1)) && text.charAt(i + 1) !== '.')
}
/** 跟在句末标点后面、算在这一句里的 */
const TRAILING = '。！？!?｡…～~'
const BRACKETS: Partial<Record<string, string>> = {
  '“': '”', '‘': '’', '「': '」', '『': '』', '（': '）', '(': ')', '《': '》', '【': '】', '〈': '〉', '〔': '〕', '"': '"',
}
const CLOSERS = '”’」』）)】》〉〕"'
/** 引号后面接着这些，引号里的话是这一句的一部分：她总说「没关系的。」这种话 */
export const QUOTE_GOES_ON = /^(?:的(?!确)|之类|[这那](?:[句番]|[种类]?话)|等等)/

/**
 * 在句末标点处断句；连着的句末标点、省略号，后面紧跟的后引号、后括号都算在这一句里。
 * 引号、括号里面不断开（「你好！我是陈默。」是一句）；"……"后面还有字的不算说完（真……真让人不爽）。
 */
export function splitSentences(text: string): string[] {
  return cutSentences(text, false)
}

/** inside：引号、括号里面的句末，也断开 */
function cutSentences(text: string, inside: boolean): string[] {
  const sentences: string[] = []
  let start = 0
  /** 外面套着的引号、括号要等的右边那个 */
  const waiting: string[] = []
  const push = (end: number) => {
    sentences.push(text.slice(start, end))
    start = end
  }
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i)
    let ended = false
    if (ch === waiting[waiting.length - 1]) {
      waiting.pop()
      // 引号、括号里最后是句末标点：（他笑了。）她也笑了。
      ended = /[。！？!?｡…]$/.test(text.slice(start, i))
    } else if (BRACKETS[ch] !== undefined && text.indexOf(BRACKETS[ch], i + 1) !== -1) {
      waiting.push(BRACKETS[ch])
      continue
    } else {
      ended = isEnd(text, i)
    }
    if (!ended) continue
    while (i + 1 < text.length) {
      const next = text.charAt(i + 1)
      if (next === waiting[waiting.length - 1]) waiting.pop()
      else if (!TRAILING.includes(next) && !(CLOSERS.includes(next) && next !== '"')) break
      i++
    }
    if (CLOSERS.includes(text.charAt(i)) && QUOTE_GOES_ON.test(text.slice(i + 1))) continue
    if (waiting.length === 0 || inside) push(i + 1)
  }
  if (start < text.length) push(text.length)
  return sentences
}

/** 最后是句末标点（后面可以跟后引号、后括号）才算说完了一句话 */
export function endsSentence(text: string): boolean {
  let end = text.trimEnd()
  while (end !== '' && CLOSERS.includes(end.charAt(end.length - 1))) end = end.slice(0, -1)
  return /[。！？!?｡…]$/.test(end) || isEnd(end, end.length - 1)
}

/** 从粗到细几种断法：换行、句末、引号括号里的句末、省略号和分号后面 */
const CUTS: ((text: string) => string[])[] = [
  (text) => text.split(/(?<=\n)/),
  splitSentences,
  (text) => cutSentences(text, true),
  (text) => text.split(/(?<=…)(?!…)|(?<=[；;])/),
]

/** 把一段文字断开，每截不超过 max；一种断法断不够细，再用更细的断那一截。最细还超过的就留着 */
function cutFine(text: string, max: number, level = 0): string[] {
  const cut = CUTS[level]
  if (text.length <= max || !cut) return [text]
  return cut(text).flatMap((part) => cutFine(part, max, level + 1))
}

/** 超过 80 字的按句子凑成几条，每条尽量不超过 80 字 */
export function splitLongNarration(text: string, max = MAX_NARRATION): string[] {
  if (text.length <= max) return [text]
  const parts: string[] = []
  let current = ''
  for (const piece of cutFine(text, max)) {
    if (current !== '' && (current + piece).trimEnd().length > max) {
      parts.push(current)
      current = ''
    }
    current += piece
  }
  if (current !== '') parts.push(current)
  return parts.map((p) => p.trim()).filter((p) => p !== '')
}
