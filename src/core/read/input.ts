import { headingLabel } from '../import/chapters'
import { INSTANT, shiftSpeed, SPEED_SECONDS, type SendSpeed } from './speed'

/**
 * 你在群里发的消息是什么（设计文档 6.8）：continue 继续、faster 快点、slower 慢点、pause 停、
 * { jump } 跳到第几章（null：像跳章但没填数字）、redo 重来、{ redo } 第几章重来（null：没填数字；2026-12-13，AI-08）、remark 感言
 */
export type UserInput =
  | 'continue'
  | 'faster'
  | 'slower'
  | 'pause'
  | 'redo'
  | { jump: number | null }
  | { redo: number | null }
  | 'remark'

/** 指令都以它开头（2026-12-08 起）；只发"继续""停"是感言 */
export const AT_ALL = '@所有人'

const COMMANDS = new Map<string, 'continue' | 'faster' | 'slower' | 'pause' | 'redo'>([
  ['继续', 'continue'],
  ['快点', 'faster'],
  ['慢点', 'slower'],
  ['停', 'pause'],
  ['停下', 'pause'],
  ['重来', 'redo'],
])

/** 跳章：从、第可有可无，一个数字（阿拉伯数字、全角数字或者中文数字），章话回节段集可有可无，开始可有可无 */
const JUMP = /^从?第?([0-9０-９]+|[零〇一二两三四五六七八九十百千]+)[章话回节段集]?(?:开始)?$/
/** 像跳章但没填数字："从第章开始""第章" */
const JUMP_EMPTY = /^从?第[章话回节段集]?(?:开始)?$/
/** 第几章重来：章节号写法和跳章一样（没有"从""开始"），后面是"重来" */
const REDO = /^第?([0-9０-９]+|[零〇一二两三四五六七八九十百千]+)[章话回节段集]?重来$/
/** 像第几章重来但没填数字："第章重来""第重来" */
const REDO_EMPTY = /^第[章话回节段集]?重来$/

/**
 * 整条去掉首尾空白，以"@所有人"开头、后面（去掉空白）正好是继续、快点、慢点、停、停下、重来，或者是跳章、第几章重来，才是指令；
 * 其他都是感言。空白包括全角空格和微信 @ 后面那种窄空格（都在 \s 里）。只有空白的不发，返回 null
 */
export function parseInput(text: string): UserInput | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  if (!trimmed.startsWith(AT_ALL)) return 'remark'
  const rest = trimmed.slice(AT_ALL.length).replace(/\s/g, '')
  const command = COMMANDS.get(rest)
  if (command) return command
  const jump = JUMP.exec(rest)
  if (jump) return { jump: chapterNumber(jump[1]!) }
  if (JUMP_EMPTY.test(rest)) return { jump: null }
  const redo = REDO.exec(rest)
  if (redo) return { redo: chapterNumber(redo[1]!) }
  if (REDO_EMPTY.test(rest)) return { redo: null }
  return 'remark'
}

const CN_DIGITS: Readonly<Record<string, number>> = { 零: 0, 〇: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9 }
const CN_UNITS: Readonly<Record<string, number>> = { 十: 10, 百: 100, 千: 1000 }

/**
 * 章节号换成整数：阿拉伯数字（全角的也行）；
 * 中文数字带十百千的按位算（"十一""一百零五""一千零十""两千三百"，"一百一"是 110），不带十百千的按位读（"三零"是 30）。认不出是 null
 */
export function chapterNumber(text: string): number | null {
  const half = text.replace(/[０-９]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
  if (/^[0-9]+$/.test(half)) return Number(half)
  if (!/^[零〇一二两三四五六七八九十百千]+$/.test(text)) return null
  if (!/[十百千]/.test(text)) return Number([...text].map((c) => CN_DIGITS[c] ?? 0).join(''))
  let total = 0
  let digit: number | null = null
  let lastUnit = 0
  let zero = false
  for (const c of text) {
    const unit = CN_UNITS[c]
    if (unit !== undefined) {
      total += (digit ?? 1) * unit // "十一"的"十"前面没有数字，算一个十
      digit = null
      lastUnit = unit
      zero = false
    } else if (c === '零' || c === '〇') {
      zero = true // 只占位："一百零五""一千零十"
    } else {
      digit = CN_DIGITS[c] ?? 0
    }
  }
  if (digit === null) return total
  // 单位后面直接跟一个数字、中间没有"零"，是下一位："一百一"是 110，"两千三"是 2300
  return total + (lastUnit > 10 && !zero ? digit * (lastUnit / 10) : digit)
}

/** 跳到还没进群的章节时，你在群里发的书签消息（设计文档 6.7），比如"@所有人 从第一话开始"（点章节列表跳章用） */
export function bookmarkText(chapterTitle: string): string {
  return `${AT_ALL} 从${headingLabel(chapterTitle)}开始`
}

/** 发"@所有人 停"以后小助手回的话（需求 READ-23） */
export const PAUSE_REPLY = '好的，先停下。要接着发，打 @ 选“继续”'
/** 跳章、第几章重来没填数字时小助手回的话 */
export const JUMP_EMPTY_REPLY = '填上第几章再发'
/** "@所有人 重来"没有能重做的（后面的都还没生成）时小助手回的话 */
export const REDO_NOTHING_REPLY = '后面还没有处理好的，不用重来'

/** "@所有人 第N章重来"这一章还没生成过时小助手回的话 */
export function redoUnprocessedReply(n: number): string {
  return `第 ${n} 章还没处理，不用重来`
}

/** 跳章、第几章重来没有这一章时小助手回的话；total 是章数（不算"开头"） */
export function jumpMissingReply(n: number, total: number): string {
  return `没有第 ${n} 章，这本书一共 ${total} 章`
}

/** 拍一拍的灰字（设计文档 6.8，照真安卓微信）：拍别人是 我拍了拍“林晚”，拍自己（name 是 null）是 我拍了拍自己 */
export function patText(name: string | null): string {
  return name === null ? '我拍了拍自己' : `我拍了拍“${name}”`
}

/** 打"@"弹出的"选择指令"里的一行（设计文档 6.8） */
export type PickCommand = 'continue' | 'faster' | 'slower' | 'pause' | 'jump' | 'redo' | 'redoChapter'

const PICK_WORDS: Readonly<Record<Exclude<PickCommand, 'jump' | 'redoChapter'>, string>> = {
  continue: '继续',
  faster: '快点',
  slower: '慢点',
  pause: '停',
  redo: '重来',
}

/**
 * 点了这一行，填进输入框的字和光标位置（放在第几个字后面）：跳章是"@所有人 从第章开始"，第几章重来是"@所有人 第章重来"，
 * 光标都在"第"后面
 */
export function commandText(command: PickCommand): { text: string; caret: number } {
  if (command === 'jump') return { text: `${AT_ALL} 从第章开始`, caret: `${AT_ALL} 从第`.length }
  if (command === 'redoChapter') return { text: `${AT_ALL} 第章重来`, caret: `${AT_ALL} 第`.length }
  const text = `${AT_ALL} ${PICK_WORDS[command]}`
  return { text, caret: text.length }
}

/** 这一行下面的灰字：按打开列表那一刻的速度（档位）和停没停写 */
export function commandHint(command: PickCommand, speed: SendSpeed, paused: boolean): string {
  const now = speed >= INSTANT ? '现在有就马上发' : `现在每 ${SPEED_SECONDS[speed]} 秒一条`
  switch (command) {
    case 'continue':
      return paused ? '接着发' : '马上发后面的'
    case 'faster': {
      if (speed >= INSTANT) return '已经最快了'
      const next = shiftSpeed(speed, 1)
      return next === INSTANT ? `${now}，改成有就马上发` : `${now}，改成 ${SPEED_SECONDS[next]} 秒`
    }
    case 'slower':
      return speed <= 0 ? '已经最慢了' : `${now}，改成 ${SPEED_SECONDS[shiftSpeed(speed, -1)]} 秒`
    case 'pause':
      return paused ? '已经停着了' : '选“继续”再接着发'
    case 'jump':
      return JUMP_EMPTY_REPLY
    case 'redo':
      return '后面还没发的重新处理'
    case 'redoChapter':
      return '整章重新处理，好了换上'
  }
}
