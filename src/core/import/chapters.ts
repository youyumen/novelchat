import type { RawChapter } from '../model'

/** 没有章节标题时，每段大约多少字（需求 IMP-05） */
export const SEGMENT_CHARS = 5000
/** 超过这个长度的行不当成章节标题 */
export const MAX_HEADING_CHARS = 30
/** 目录里的一项下面最多有这么多字（题词、译者之类）；再多就是正文 */
export const MAX_TOC_CHARS = 500

const NUM = '0-9０-９零〇一二三四五六七八九十百千万两'
/** 括号里（第 1 组）是去掉"正文"以后的那部分，headingLabel 用 */
const HEADING = new RegExp(`^(?:正文\\s*)?(第\\s*[${NUM}]+\\s*[章节回卷集部篇话]|序章|楔子|引子|尾声|番外|外传|后记)`)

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

/** 标题里"第一话""第3章""序章"这部分（去掉"正文"和空白）；不是这种标题（开头、第 N 段）就是整个标题 */
export function headingLabel(title: string): string {
  return HEADING.exec(title)?.[1]?.replace(/\s/g, '') ?? title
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
  if (found.length === 0) return toChapters(segmentDrafts(preface))

  // 目录：最前面的标题后来又出现一次，下面的文字又很短（目录最后一项下面常跟着题词、译者），是目录里的。
  // 目录项不成章，下面的文字并进"开头"。文字长的不算：分卷的书章节号会从头数，标题会重复
  const sameTitle = (a: string, b: string) => a.replace(/\s/g, '') === b.replace(/\s/g, '')
  while (found.length > 1) {
    const first = found[0]!
    const chars = first.lines.reduce((n, line) => n + line.length, 0)
    if (chars > MAX_TOC_CHARS || !found.slice(1).some((d) => sameTitle(d.title, first.title))) break
    preface.push(...first.lines)
    found.shift()
  }

  const drafts: Draft[] = []
  const prefaceChars = preface.reduce((n, line) => n + line.length, 0)
  // 真正的"开头"（书名、作者、简介）很短；太长的多半是没认出标题的正文，按段切开照常发
  if (prefaceChars > SEGMENT_CHARS) drafts.push(...segmentDrafts(preface))
  else if (preface.length > 0) drafts.push({ title: '开头', lines: preface, isPreface: true })
  for (const d of found) if (d.lines.length > 0) drafts.push(d)
  return toChapters(drafts)
}

function toChapters(drafts: Draft[]): RawChapter[] {
  return drafts.map((d, index) => ({ index, title: d.title, text: d.lines.join('\n'), isPreface: d.isPreface }))
}

function segmentDrafts(paras: string[]): Draft[] {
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
  return segments.map((s, i) => ({ title: `第 ${i + 1} 段`, lines: s, isPreface: false }))
}
