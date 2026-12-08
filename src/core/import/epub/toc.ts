import { dirOf, fragmentOf, resolvePath } from './paths'
import { tokenize } from './xml'

/** 目录里的一项：按目录顺序展开成一串，parent 是上一级（卷） */
export interface TocEntry {
  title: string
  /** 指向的网页在压缩包里的路径；只是分组、不指向哪里的项是 null */
  path: string | null
  /** 网页里的 #位置 */
  fragment: string | null
  parent: TocEntry | null
}

/** 源码里的换行、缩进并成一个空格；全角空格（"第一话　「…」"）留着 */
const clean = (s: string) => s.replace(/[ \t\r\n\f]+/g, ' ').trim()

/** EPUB3 的目录页：<nav epub:type="toc"> 里一层层的 <ol><li><a href> */
export function readNav(xhtml: string, navPath: string): TocEntry[] {
  const base = dirOf(navPath)
  const entries: TocEntry[] = []
  /** 正在读的 li；collecting：还在读它自己的标题（遇到下一级 ol 就不读了） */
  const stack: { entry: TocEntry; collecting: boolean }[] = []
  let inToc = 0
  let navDepth = 0
  for (const t of tokenize(xhtml)) {
    if (t.type === 'open' && t.name === 'nav' && !t.selfClosing) {
      navDepth++
      const type = t.attrs['epub:type'] ?? t.attrs['type'] ?? t.attrs['role'] ?? ''
      if (inToc === 0 && /(^|\s)(toc|doc-toc)(\s|$)/.test(type)) inToc = navDepth
      continue
    }
    if (t.type === 'close' && t.name === 'nav') {
      if (inToc === navDepth) inToc = 0
      navDepth--
      continue
    }
    if (inToc === 0) continue
    const top = stack[stack.length - 1]
    if (t.type === 'open') {
      if (t.name === 'li' && !t.selfClosing) {
        const entry: TocEntry = { title: '', path: null, fragment: null, parent: top?.entry ?? null }
        entries.push(entry)
        stack.push({ entry, collecting: true })
      } else if (t.name === 'ol' && top) {
        top.collecting = false
      } else if (t.name === 'a' && top?.collecting && t.attrs['href'] && top.entry.path === null) {
        top.entry.path = resolvePath(base, t.attrs['href'])
        top.entry.fragment = fragmentOf(t.attrs['href'])
      }
    } else if (t.type === 'close') {
      if (t.name === 'li') stack.pop()
    } else if (top?.collecting) {
      top.entry.title += t.text
    }
  }
  return finish(entries)
}

/** EPUB2 的 toc.ncx：一层层的 <navPoint><navLabel><text>…</text></navLabel><content src=…/> */
export function readNcx(xml: string, ncxPath: string): TocEntry[] {
  const base = dirOf(ncxPath)
  const entries: TocEntry[] = []
  const stack: TocEntry[] = []
  let inLabel = 0
  for (const t of tokenize(xml)) {
    const top = stack[stack.length - 1]
    if (t.type === 'open') {
      if (t.name === 'navpoint' && !t.selfClosing) {
        const entry: TocEntry = { title: '', path: null, fragment: null, parent: top ?? null }
        entries.push(entry)
        stack.push(entry)
      } else if (t.name === 'navlabel' && !t.selfClosing) {
        inLabel++
      } else if (t.name === 'content' && top && t.attrs['src'] && top.path === null) {
        top.path = resolvePath(base, t.attrs['src'])
        top.fragment = fragmentOf(t.attrs['src'])
      }
    } else if (t.type === 'close') {
      if (t.name === 'navpoint') stack.pop()
      else if (t.name === 'navlabel') inLabel = Math.max(0, inLabel - 1)
    } else if (inLabel > 0 && top) {
      top.title += t.text
    }
  }
  return finish(entries)
}

function finish(entries: TocEntry[]): TocEntry[] {
  for (const e of entries) e.title = clean(e.title)
  return entries
}
