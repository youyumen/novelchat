/** 旁白超过这个字数就拆（需求 REC-04） */
export const MAX_NARRATION = 80

const ENDS = '。！？…'
const TRAILING = '。！？…”’」』）)】'

/** current 里有没配对的直引号时，后面的 " 才是后引号 */
const hasOpenStraightQuote = (current: string) => (current.split('"').length - 1) % 2 === 1

/** 在句末标点处断句；句末标点后面紧跟的标点、后引号、后括号算在这一句里 */
export function splitSentences(text: string): string[] {
  const sentences: string[] = []
  let current = ''
  for (let i = 0; i < text.length; i++) {
    const ch = text.charAt(i)
    current += ch
    if (!ENDS.includes(ch)) continue
    while (i + 1 < text.length) {
      const next = text.charAt(i + 1)
      if (!TRAILING.includes(next) && !(next === '"' && hasOpenStraightQuote(current))) break
      i++
      current += next
    }
    sentences.push(current)
    current = ''
  }
  if (current !== '') sentences.push(current)
  return sentences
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
  return parts
}
