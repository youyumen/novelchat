import type { RawChapter } from '../model'

/** 没有章节标题时，每段大约多少字（需求 IMP-05） */
export const SEGMENT_CHARS = 5000
/** 超过这个长度的行不当成章节标题 */
export const MAX_HEADING_CHARS = 30

const NUM = '0-9０-９零〇一二三四五六七八九十百千万两'
const HEADING = new RegExp(`^(?:第[${NUM}]+[章节回卷集部篇]|序章|楔子|引子|尾声|番外|后记)`)

/** 去掉每行首尾的空白（trim 也会去掉全角空格），丢掉空行 */
export function cleanLines(text: string): string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
}

export function isHeading(line: string): boolean {
  return line.length <= MAX_HEADING_CHARS && HEADING.test(line)
}

interface Draft {
  title: string
  lines: string[]
  isPreface: boolean
}

export function splitChapters(text: string): RawChapter[] {
  const lines = cleanLines(text)
  const preface: string[] = []
  const found: Draft[] = []
  for (const line of lines) {
    const last: Draft | undefined = found[found.length - 1]
    if (isHeading(line)) found.push({ title: line, lines: [], isPreface: false })
    else if (last) last.lines.push(line)
    else preface.push(line)
  }
  if (found.length === 0) return splitSegments(preface)

  const drafts: Draft[] = []
  if (preface.length > 0) drafts.push({ title: '开头', lines: preface, isPreface: true })
  for (const d of found) if (d.lines.length > 0) drafts.push(d)
  return drafts.map((d, index) => ({ index, title: d.title, text: d.lines.join('\n'), isPreface: d.isPreface }))
}

function splitSegments(paras: string[]): RawChapter[] {
  const segments: string[][] = []
  let current: string[] = []
  let length = 0
  for (const p of paras) {
    current.push(p)
    length += p.length
    if (length >= SEGMENT_CHARS) {
      segments.push(current)
      current = []
      length = 0
    }
  }
  if (current.length > 0) segments.push(current)
  return segments.map((s, i) => ({ index: i, title: `第 ${i + 1} 段`, text: s.join('\n'), isPreface: false }))
}
