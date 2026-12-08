import { strToU8, zipSync, type Zippable } from 'fflate'

/** 测试里现做的小 epub（计划 12） */

/** 只有文件头的 PNG：imageInfo 读得出宽高就够了 */
export function png(width: number, height: number): Uint8Array {
  const b = new Uint8Array(33)
  b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52])
  new DataView(b.buffer).setUint32(16, width)
  new DataView(b.buffer).setUint32(20, height)
  return b
}

/** 一个正文网页 */
export const page = (body: string, head = '<title>x</title>') =>
  `<?xml version="1.0" encoding="utf-8"?>\n<!DOCTYPE html>\n<html xmlns="http://www.w3.org/1999/xhtml"><head>${head}</head><body>${body}</body></html>`

export interface FixtureItem {
  id: string
  href: string
  type?: string
  properties?: string
}

/** 清单文件：items 是 manifest，spine 是 idref 的顺序 */
export function opf(items: FixtureItem[], spine: string[], toc?: string): string {
  const manifest = items
    .map((i) => `<item id="${i.id}" href="${i.href}" media-type="${i.type ?? 'application/xhtml+xml'}"${i.properties ? ` properties="${i.properties}"` : ''}/>`)
    .join('\n')
  return `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="2.0"><metadata/>
<manifest>${manifest}</manifest>
<spine${toc ? ` toc="${toc}"` : ''}>${spine.map((id) => `<itemref idref="${id}"/>`).join('')}</spine></package>`
}

/** 目录树的一项：[标题, 地址, 下一级] */
export type Point = [string, string, Point[]?]

export function ncx(points: Point[]): string {
  let order = 0
  const render = (p: Point): string =>
    `<navPoint id="n${++order}" playOrder="${order}"><navLabel><text>${p[0]}</text></navLabel><content src="${p[1]}"/>${(p[2] ?? []).map(render).join('')}</navPoint>`
  return `<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/"><navMap>${points.map(render).join('')}</navMap></ncx>`
}

export function nav(points: Point[]): string {
  const render = (p: Point): string =>
    `<li>${p[1] ? `<a href="${p[1]}">${p[0]}</a>` : `<span>${p[0]}</span>`}${p[2]?.length ? `<ol>${p[2].map(render).join('')}</ol>` : ''}</li>`
  return page(`<nav epub:type="landmarks"><ol><li><a href="x.xhtml">不要这个</a></li></ol></nav><nav epub:type="toc"><h1>目录</h1><ol>${points.map(render).join('')}</ol></nav>`)
}

export const CONTAINER = `<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`

/** 打包成 epub：files 的路径相对压缩包根目录；不给 container.xml 就用默认的（清单在 OEBPS/content.opf） */
export function zipEpub(files: Record<string, string | Uint8Array>): Uint8Array {
  const all: Zippable = { mimetype: [strToU8('application/epub+zip'), { level: 0 }] }
  if (!('META-INF/container.xml' in files)) all['META-INF/container.xml'] = strToU8(CONTAINER)
  for (const [path, content] of Object.entries(files)) all[path] = typeof content === 'string' ? strToU8(content) : content
  return zipSync(all)
}
