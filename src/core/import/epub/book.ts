import type { RawChapter } from '../../model'
import { headingLabel, isHeading, splitChapters } from '../chapters'
import { OBJECT_MARK } from '../decode'
import type { PageContent } from './content'
import { dirOf, resolvePath } from './paths'
import type { TocEntry } from './toc'

/** 阅读顺序里的一个网页 */
export interface SpinePage {
  path: string
  content: PageContent
}

export interface EpubText {
  chapters: RawChapter[]
  /** 第 no 张图在压缩包里的路径 */
  imagePaths: string[]
}

/** 一段：文字，或者一张图（压缩包里的路径） */
type Item = { kind: 'text'; text: string } | { kind: 'image'; path: string }

/** 目录里排在最前面、名字是这些的项并进"开头"（目录里没有像章节标题的项时用；比较时去掉空白、不分大小写） */
const FRONT_MATTER = new Set(
  [
    '封面', '扉页', '扉頁', '书名页', '書名頁', '版权', '版權', '版权信息', '版權信息', '版权页', '版權頁', '版权声明', '版權聲明',
    '制作信息', '製作信息', '目录', '目錄', '简介', '簡介', '内容简介', '內容簡介', '彩页', '彩頁', '彩插', '插图', '插圖', '插画', '插畫',
    'cover', 'titlepage', 'title', 'contents', 'tableofcontents', 'toc', 'copyright',
  ],
)

const squash = (s: string) => s.replace(/\s/g, '')

/**
 * 按目录把网页切成章节（计划 12，设计文档 3.4）。usableImage：这张图在书里、格式认得出来。
 * 目录用不上（没有、或者切不出两章）就把全书连成一篇，按 txt 的规则切。
 */
export function buildChapters(pages: SpinePage[], toc: TocEntry[], usableImage: (path: string) => boolean): EpubText {
  // 1. 全书的段落连成一串；记下每个网页、每个 id 从第几段开始
  const items: Item[] = []
  const pageStart = new Map<string, number>()
  const idStart = new Map<string, number>()
  for (const page of pages) {
    const local: number[] = []
    const base = dirOf(page.path)
    page.content.blocks.forEach((block, i) => {
      local[i] = items.length
      if (block.kind === 'text') items.push(block)
      else {
        const path = resolvePath(base, block.src)
        if (path !== null && usableImage(path)) items.push({ kind: 'image', path })
      }
    })
    local[page.content.blocks.length] = items.length
    if (!pageStart.has(page.path)) pageStart.set(page.path, local[0]!)
    for (const [id, block] of page.content.ids) idStart.set(`${page.path}#${id}`, local[block]!)
  }

  // 2. 目录里每一项从哪一段开始；指向书里没有的网页的不要
  const points = toc
    .map((entry, order) => {
      if (entry.path === null || !pageStart.has(entry.path)) return null
      const at = (entry.fragment !== null ? idStart.get(`${entry.path}#${entry.fragment}`) : undefined) ?? pageStart.get(entry.path)!
      return { entry, at, order }
    })
    .filter((p): p is { entry: TocEntry; at: number; order: number } => p !== null)
    .sort((a, b) => a.at - b.at || a.order - b.order)

  // 3. "开头"：第一个像章节标题的项之前的都并进去；一个都没有，就只并最前面那几个"封面""目录"之类
  let first = points.findIndex((p) => isHeading(p.entry.title))
  if (first === -1) {
    first = 0
    while (first < points.length && FRONT_MATTER.has(squash(points[first]!.entry.title).toLowerCase())) first++
  }
  const prefaceEnd = first < points.length ? points[first]!.at : items.length
  const drafts: { title: string; items: Item[]; isPreface: boolean }[] = []
  const preface = items.slice(0, prefaceEnd)
  if (preface.length > 0) drafts.push({ title: '开头', items: preface, isPreface: true })
  for (let i = first; i < points.length; i++) {
    const { entry, at } = points[i]!
    const end = i + 1 < points.length ? points[i + 1]!.at : items.length
    const title = fullTitle(entry)
    const body = dropTitleLines(items.slice(at, end), [entry.title, title])
    if (body.length > 0) drafts.push({ title, items: body, isPreface: false })
  }

  // 4. 切不出两章：目录用不上，按 txt 的规则切
  const imagePaths: string[] = []
  const imageNo = new Map<string, number>()
  const lineOf = (item: Item): string => {
    if (item.kind === 'text') return item.text
    let no = imageNo.get(item.path)
    if (no === undefined) {
      no = imagePaths.length
      imagePaths.push(item.path)
      imageNo.set(item.path, no)
    }
    return OBJECT_MARK + String(no)
  }
  if (drafts.filter((d) => !d.isPreface).length < 2) {
    return { chapters: splitChapters(items.map(lineOf).join('\n')), imagePaths }
  }
  const chapters = drafts.map((d, index) => ({ index, title: d.title, text: d.items.map(lineOf).join('\n'), isPreface: d.isPreface }))
  return { chapters, imagePaths }
}

/** 上面有一级是卷（"第一卷 少年"），章节名前面加上卷名，书签才不会每卷重名；已经带着卷号的不加 */
function fullTitle(entry: TocEntry): string {
  for (let p = entry.parent; p !== null; p = p.parent) {
    if (isHeading(p.title) && /[卷集部篇]$/.test(headingLabel(p.title))) {
      return squash(entry.title).startsWith(headingLabel(p.title)) ? entry.title : `${p.title} ${entry.title}`
    }
  }
  return entry.title
}

/** 一章开头的一段或几段连起来是章节名的开头部分（正文里又写了一遍标题），去掉 */
function dropTitleLines(items: Item[], titles: string[]): Item[] {
  let drop = 0
  for (const title of titles.map(squash)) {
    if (title === '') continue
    let acc = ''
    let k = 0
    while (k < items.length) {
      const item = items[k]!
      if (item.kind !== 'text') break
      const next = acc + squash(item.text)
      if (!title.startsWith(next)) break
      acc = next
      k++
    }
    drop = Math.max(drop, k)
  }
  return items.slice(drop)
}
