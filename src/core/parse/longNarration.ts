/** 旁白超过这个字数就拆（需求 REC-04） */
export const MAX_NARRATION = 80

const ENDS = '。！？…'
const TRAILING = '。！？…”’」』）)】'

/** 在句末标点处断句；句末标点后面紧跟的标点、后引号、后括号算在这一句里 */
export function splitSentences(text: string): string[] {
  const sentences: string[] = []
  let current = ''
  let inStraightQuote = false // 直引号前后一样，从头数着走：数到单数个时在引号里
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i)
    current += ch
    if (ch === '"') inStraightQuote = !inStraightQuote
    if (!ENDS.includes(ch)) continue
    while (i + 1 < text.length) {
      const next = text.charAt(i + 1)
      const closesQuote = next === '"' && inStraightQuote
      if (!TRAILING.includes(next) && !closesQuote) break
      if (closesQuote) inStraightQuote = false
      i++
      current += next
    }
    sentences.push(current)
    current = ''
  }
  if (current !== '') sentences.push(current)
  return sentences
}

const CLOSERS = '”’」』）)】"'

/** 最后是句末标点（后面可以跟后引号、后括号）才算说完了一句话 */
export function endsSentence(text: string): boolean {
  let end = text.trimEnd()
  while (end !== '' && CLOSERS.includes(end.charAt(end.length - 1))) end = end.slice(0, -1)
  return end !== '' && ENDS.includes(end.charAt(end.length - 1))
}

/** 超过 80 字的旁白按句子凑成几条，每条尽量不超过 80 字 */
export function splitLongNarration(text: string, max = MAX_NARRATION): string[] {
  if (text.length <= max) return [text]
  const parts: string[] = []
  let current = ''
  for (const sentence of splitSentences(text)) {
    if (current !== '' && current.length + sentence.length > max) {
      parts.push(current)
      current = ''
    }
    current += sentence
  }
  if (current !== '') parts.push(current)
  return parts.map((p) => p.trim())
}
