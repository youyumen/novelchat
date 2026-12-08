import { dirOf, resolvePath } from './paths'
import { tokenize } from './xml'

/** 清单文件（.opf）里用得到的东西 */
export interface EpubPackage {
  /** 正文网页按阅读顺序的路径 */
  spine: string[]
  /** 路径 → 类型（media-type） */
  types: Map<string, string>
  /** EPUB3 的目录页 */
  navPath: string | null
  /** EPUB2 的 toc.ncx */
  ncxPath: string | null
}

/** META-INF/container.xml 里第一个清单文件的路径；没有就是 null */
export function readContainer(xml: string): string | null {
  for (const t of tokenize(xml)) {
    if (t.type === 'open' && t.name === 'rootfile' && t.attrs['full-path']) return t.attrs['full-path']
  }
  return null
}

/** 读清单文件（opfPath 是它在压缩包里的路径，里面的地址相对它所在的文件夹） */
export function readPackage(xml: string, opfPath: string): EpubPackage {
  const base = dirOf(opfPath)
  const byId = new Map<string, { path: string; type: string; properties: string }>()
  const idrefs: string[] = []
  let tocId: string | null = null
  for (const t of tokenize(xml)) {
    if (t.type !== 'open') continue
    if (t.name === 'item' && t.attrs['id'] && t.attrs['href']) {
      const path = resolvePath(base, t.attrs['href'])
      if (path !== null) byId.set(t.attrs['id'], { path, type: (t.attrs['media-type'] ?? '').toLowerCase(), properties: t.attrs['properties'] ?? '' })
    } else if (t.name === 'spine') {
      tocId = t.attrs['toc'] ?? null
    } else if (t.name === 'itemref' && t.attrs['idref']) {
      idrefs.push(t.attrs['idref'])
    }
  }
  const items = [...byId.values()]
  const spine = idrefs.map((id) => byId.get(id)?.path).filter((p): p is string => p !== undefined)
  const nav = items.find((i) => i.properties.split(/\s+/).includes('nav'))
  const ncx = (tocId !== null ? byId.get(tocId) : undefined) ?? items.find((i) => i.type === 'application/x-dtbncx+xml')
  return {
    spine,
    types: new Map(items.map((i) => [i.path, i.type])),
    navPath: nav?.path ?? null,
    ncxPath: ncx?.path ?? null,
  }
}

/** META-INF/encryption.xml 里加了密的文件（路径相对压缩包根目录） */
export function readEncrypted(xml: string): string[] {
  const paths: string[] = []
  for (const t of tokenize(xml)) {
    if (t.type === 'open' && t.name === 'cipherreference' && t.attrs['uri']) {
      const path = resolvePath('', t.attrs['uri'])
      if (path !== null) paths.push(path)
    }
  }
  return paths
}
