import { tokenize } from './xml'

/** 网页里的一段：文字，或者单独占一段的图（src 是网页里写的地址，还没换成书里的路径） */
export type Block = { kind: 'text'; text: string } | { kind: 'image'; src: string }

export interface PageContent {
  blocks: Block[]
  /** 元素的 id → 它从第几段开始（目录里"网页#位置"切章用） */
  ids: Map<string, number>
}

/** 遇到这些标签就断成新的一段（设计文档 3.3） */
const BLOCK = new Set([
  'html', 'body', 'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'li', 'ul', 'ol', 'dl', 'dt', 'dd',
  'blockquote', 'aside', 'section', 'article', 'header', 'footer', 'nav', 'main', 'figure', 'figcaption',
  'table', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th', 'caption', 'pre', 'address', 'center', 'hr', 'br',
])
/** 里面的东西都不要 */
const SKIP = new Set(['head', 'script', 'style', 'rp', 'svg-title'])

/**
 * 一个正文网页变成一串段落（计划 12，设计文档 3.3）：块元素和换行断段；注音写成"正文（注音）"；
 * 单独占一段的图记下地址，夹在字中间的图不要。
 */
export function readPage(xhtml: string): PageContent {
  const blocks: Block[] = []
  const ids = new Map<string, number>()
  let text = ''
  let images: string[] = []
  let skip = 0
  /** 正在读的注音：正文和注音分开攒，读完 </ruby> 再拼 */
  let ruby: { base: string; rt: string; inRt: number } | null = null

  const flush = () => {
    const t = tidy(text)
    if (t !== '') blocks.push({ kind: 'text', text: t })
    else for (const src of images) blocks.push({ kind: 'image', src })
    text = ''
    images = []
  }
  const addText = (s: string) => {
    if (ruby) {
      if (ruby.inRt > 0) ruby.rt += s
      else ruby.base += s
    } else text += s
  }

  for (const token of tokenize(xhtml)) {
    if (token.type === 'text') {
      if (skip === 0) addText(token.text)
      continue
    }
    const { name } = token
    if (token.type === 'close') {
      if (SKIP.has(name)) skip = Math.max(0, skip - 1)
      else if (skip > 0) continue
      else if (name === 'rt' && ruby) ruby.inRt = Math.max(0, ruby.inRt - 1)
      else if (name === 'ruby' && ruby) {
        const base = ruby.base
        const rt = tidy(ruby.rt)
        ruby = null
        text += rt === '' || rt === tidy(base) ? base : `${base}（${rt}）`
      } else if (BLOCK.has(name)) flush()
      continue
    }
    // 开始标签
    if (SKIP.has(name)) {
      if (!token.selfClosing) skip++
      continue
    }
    if (skip > 0) continue
    if (name === 'ruby' && !token.selfClosing) {
      ruby = { base: '', rt: '', inRt: 0 }
      continue
    }
    if (name === 'rt' && ruby && !token.selfClosing) {
      ruby.inRt++
      continue
    }
    if (BLOCK.has(name)) flush()
    const id = token.attrs['id']
    if (id && !ids.has(id)) ids.set(id, blocks.length)
    if (name === 'img' || name === 'image') {
      const src = token.attrs['src'] ?? token.attrs['href'] ?? token.attrs['xlink:href']
      if (src) images.push(src)
    }
  }
  flush()
  return { blocks, ids }
}

const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}，。！？、；：「」『』（）〈〉《》【】—…“”‘’]/u

/**
 * 一段文字收拾干净：源码里段落中间的换行，挨着汉字的去掉、别的变成空格；连着的空格并成一个；去掉首尾空白
 */
function tidy(raw: string): string {
  return raw
    .replace(/[ \t\r\f]*\n\s*/g, (m: string, offset: number, all: string) =>
      CJK.test(all.charAt(offset - 1)) || CJK.test(all.charAt(offset + m.length)) ? '' : ' ',
    )
    .replace(/[ \t\r\f]+/g, ' ')
    .trim()
}
