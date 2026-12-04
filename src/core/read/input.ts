import { headingLabel } from '../import/chapters'

/** 你在群里发的消息是什么（设计文档 6.8）：continue 继续、faster 快点、slower 慢点、remark 感言 */
export type UserInput = 'continue' | 'faster' | 'slower' | 'remark'

const COMMANDS = new Map<string, UserInput>([
  ['继续', 'continue'],
  ['快点', 'faster'],
  ['慢点', 'slower'],
])

/** 整条去掉首尾空白以后一字不差才是指令（"继续读吧"不算），其他都是感言；只有空白的不发，返回 null */
export function parseInput(text: string): UserInput | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  return COMMANDS.get(trimmed) ?? 'remark'
}

/** 跳到还没进群的章节时，你在群里发的书签消息（设计文档 6.7），比如"@所有人 从第一话开始" */
export function bookmarkText(chapterTitle: string): string {
  return `@所有人 从${headingLabel(chapterTitle)}开始`
}
