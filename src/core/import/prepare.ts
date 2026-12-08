import { splitBatches } from '../ai/batches'
import type { RawChapter } from '../model'
import { splitUnits } from '../parse/units'
import { splitChapters } from './chapters'
import { decodeText, ImportError, MAX_FILE_BYTES } from './decode'
import { isZip, MAX_EPUB_BYTES, readEpub, type EpubImage } from './epub'

export interface PreparedChapter extends RawChapter {
  /** 这一章要分几批交给 AI */
  batchCount: number
}

/** 选好文件后先按扩展名查大小（读的时候再按内容查一次）：txt 20MB、epub 100MB；没超过返回 null */
export function tooLargeMessage(name: string, size: number): string | null {
  if (/\.epub$/i.test(name)) return size > MAX_EPUB_BYTES ? 'epub 文件超过 100MB，不能导入' : null
  return size > MAX_FILE_BYTES ? '文件超过 20MB，不能导入' : null
}

/** 书名：文件名去掉 .txt 或 .epub */
export const bookTitleOf = (fileName: string): string => fileName.replace(/\.(txt|epub)$/i, '')

/** 准备好的一本书：章节和插图（txt 没有插图） */
export interface PreparedBook {
  chapters: PreparedChapter[]
  images: EpubImage[]
}

/**
 * 导入前的准备（设计文档 6.1）：文件开头是 zip 的标记就按 epub 读（计划 12），不然按 txt 解码、切章节；
 * 再算每章分几批。界面上放进 Web Worker 里跑
 */
export function prepareImport(bytes: Uint8Array): PreparedBook {
  let chapters: RawChapter[]
  let images: EpubImage[] = []
  if (isZip(bytes)) ({ chapters, images } = readEpub(bytes))
  else chapters = splitChapters(decodeText(bytes).text)
  if (chapters.length === 0) throw new ImportError('empty', '文件是空的，不能导入')
  return { chapters: chapters.map((c) => ({ ...c, batchCount: splitBatches(splitUnits(c.text)).length })), images }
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
