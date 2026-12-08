import { unzipSync, type Unzipped } from 'fflate'
import type { RawChapter } from '../../model'
import { decodeBytes, ImportError, OBJECT_MARK } from '../decode'
import { buildChapters, type SpinePage } from './book'
import { readPage } from './content'
import { imageInfo, type ImageInfo } from './imageSize'
import { dirOf, resolvePath } from './paths'
import { readContainer, readEncrypted, readPackage } from './pkg'
import { readNav, readNcx, type TocEntry } from './toc'

/** 超过 100MB 的 epub 不导入（需求 IMP-09；epub 里大多是图） */
export const MAX_EPUB_BYTES = 100 * 1024 * 1024

/** 一张要发的插图：no 是这本书里第几张（从 0 数），原文里写成 U+FFFC 加 no */
export interface EpubImage extends ImageInfo {
  no: number
  data: Uint8Array
}

export interface EpubBook {
  chapters: RawChapter[]
  images: EpubImage[]
}

/** 文件开头是 zip 的标记（PK\3\4）：按 epub 读 */
export function isZip(bytes: Uint8Array): boolean {
  return bytes[0] === 0x50 && bytes[1] === 0x4b && bytes[2] === 0x03 && bytes[3] === 0x04
}

const TEXT_FILE = /\.(xml|opf|ncx|xhtml|html|htm|xht)$/i

const bad = () => new ImportError('badEpub', '这个 epub 文件坏了，读不出来')

/** 读一本 epub（计划 12，设计文档第 3、4 节）：章节和要发的插图。读不出来抛 ImportError */
export function readEpub(bytes: Uint8Array): EpubBook {
  if (bytes.length > MAX_EPUB_BYTES) throw new ImportError('tooLarge', 'epub 文件超过 100MB，不能导入')
  // 先只解压文字文件；字体、样式表、脚本不解，图片等知道要哪几张再解
  const files = unzip(bytes, (name) => TEXT_FILE.test(name))
  const text = (path: string): string | null => {
    const data = files[path]
    return data ? decodeBytes(data).text : null
  }

  const container = text('META-INF/container.xml')
  const opfPath = container !== null ? readContainer(container) : null
  const opf = opfPath !== null ? text(opfPath) : null
  if (opfPath === null || opf === null) throw bad()
  const pkg = readPackage(opf, opfPath)

  const encryption = text('META-INF/encryption.xml')
  if (encryption !== null) {
    const spine = new Set(pkg.spine)
    if (readEncrypted(encryption).some((p) => spine.has(p))) throw new ImportError('drm', '这本书加了防复制保护，读不出来')
  }

  let toc: TocEntry[] = []
  const nav = pkg.navPath !== null ? text(pkg.navPath) : null
  if (nav !== null) toc = readNav(nav, pkg.navPath!)
  const ncx = pkg.ncxPath !== null ? text(pkg.ncxPath) : null
  if (toc.length === 0 && ncx !== null) toc = readNcx(ncx, pkg.ncxPath!)

  const pages: SpinePage[] = []
  for (const path of pkg.spine) {
    const xhtml = text(path)
    if (xhtml !== null) pages.push({ path, content: readPage(xhtml) })
  }

  // 网页里用到的图，再解压这几张、读出宽高；认不出的不发
  const wanted = new Set<string>()
  for (const page of pages) {
    for (const block of page.content.blocks) {
      const path = block.kind === 'image' ? resolvePath(dirOf(page.path), block.src) : null
      if (path !== null) wanted.add(path)
    }
  }
  const imageFiles = wanted.size > 0 ? unzip(bytes, (name) => wanted.has(name)) : {}
  const usable = new Map<string, { info: ImageInfo; data: Uint8Array }>()
  for (const [path, data] of Object.entries(imageFiles)) {
    const info = imageInfo(data)
    if (info) usable.set(path, { info, data })
  }

  const { chapters, imagePaths } = buildChapters(pages, toc, (path) => usable.has(path))
  const hasText = chapters.some((c) => c.text.split('\n').some((line) => line !== '' && !line.startsWith(OBJECT_MARK)))
  if (!hasText) throw new ImportError('noText', '这本书里没有文字，不能导入')
  const images = imagePaths.map((path, no) => {
    const { info, data } = usable.get(path)!
    return { no, ...info, data }
  })
  return { chapters, images }
}

function unzip(bytes: Uint8Array, keep: (name: string) => boolean): Unzipped {
  try {
    return unzipSync(bytes, { filter: (file) => keep(file.name) })
  } catch {
    throw bad()
  }
}
