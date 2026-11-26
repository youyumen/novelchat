import { splitBatches } from '../ai/batches'
import type { RawChapter } from '../model'
import { splitUnits } from '../parse/units'
import { splitChapters } from './chapters'
import { decodeText, ImportError } from './decode'

export interface PreparedChapter extends RawChapter {
  /** 这一章要分几批交给 AI */
  batchCount: number
}

/** 导入前的准备：解码 → 切章节 → 每章分几批（设计文档 6.1）。界面上放进 Web Worker 里跑 */
export function prepareImport(bytes: Uint8Array): PreparedChapter[] {
  const { text } = decodeText(bytes)
  const chapters = splitChapters(text)
  if (chapters.length === 0) throw new ImportError('empty', '文件是空的，不能导入')
  return chapters.map((c) => ({ ...c, batchCount: splitBatches(splitUnits(c.text)).length }))
}

/** 第一版的伪装群名（需求 IMP-06） */
export const GROUP_NAMES = [
  '项目对接群',
  '产品需求讨论',
  '周末羽毛球',
  '部门通知群',
  '季度复盘小组',
  '技术交流群',
  '午饭搭子',
  '周报提交群',
  '客户沟通群',
  '设计评审',
  '小区业主群',
  '相亲相爱一家人',
]

export function pickGroupName(random: () => number = Math.random): string {
  return GROUP_NAMES[Math.floor(random() * GROUP_NAMES.length)]!
}
