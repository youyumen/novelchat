import { headingLabel } from '../import/chapters'

/** 你在群里发的消息是什么（设计文档 6.8）：continue 继续、faster 快点、slower 慢点、pause 停、remark 感言 */
export type UserInput = 'continue' | 'faster' | 'slower' | 'pause' | 'remark'

const COMMANDS = new Map<string, UserInput>([
  ['继续', 'continue'],
  ['快点', 'faster'],
  ['慢点', 'slower'],
  ['停', 'pause'],
  ['停下', 'pause'],
])

/** 整条去掉首尾空白以后一字不差才是指令（"继续读吧""停一下"不算），其他都是感言；只有空白的不发，返回 null */
export function parseInput(text: string): UserInput | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  return COMMANDS.get(trimmed) ?? 'remark'
}

/** 跳到还没进群的章节时，你在群里发的书签消息（设计文档 6.7），比如"@所有人 从第一话开始" */
export function bookmarkText(chapterTitle: string): string {
  return `@所有人 从${headingLabel(chapterTitle)}开始`
}

/** 发"停""停下"以后小助手回的话（需求 READ-23） */
export const PAUSE_REPLY = '好的，先停下，发“继续”接着发'

/** 拍一拍的灰字（设计文档 6.8，照真安卓微信）：拍别人是 我拍了拍“林晚”，拍自己（name 是 null）是 我拍了拍自己 */
export function patText(name: string | null): string {
  return name === null ? '我拍了拍自己' : `我拍了拍“${name}”`
}
