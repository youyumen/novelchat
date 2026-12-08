/**
 * epub 里的 XML / XHTML 拆成一串标签和文字（计划 12）。Web Worker 和测试环境里都没有浏览器的网页解析，
 * 所以自己写一个：只认开始标签、结束标签、属性和文字，注释、DOCTYPE、<?xml?> 跳过，CDATA 当文字。
 * 标签名、属性名都转成小写；标签名去掉命名空间前缀（svg:image → image），属性名保留（xlink:href）。
 */

export type XmlToken =
  | { type: 'open'; name: string; attrs: Record<string, string>; selfClosing: boolean }
  | { type: 'close'; name: string }
  | { type: 'text'; text: string }

/** 里面的内容原样跳到结束标签（可能有 < 号） */
const RAW_TEXT = new Set(['script', 'style'])

export function tokenize(source: string): XmlToken[] {
  const tokens: XmlToken[] = []
  let i = 0
  const n = source.length
  const pushText = (raw: string) => {
    if (raw !== '') tokens.push({ type: 'text', text: decodeEntities(raw) })
  }
  while (i < n) {
    const lt = source.indexOf('<', i)
    if (lt === -1) {
      pushText(source.slice(i))
      break
    }
    pushText(source.slice(i, lt))
    if (source.startsWith('<!--', lt)) {
      const end = source.indexOf('-->', lt + 4)
      i = end === -1 ? n : end + 3
    } else if (source.startsWith('<![CDATA[', lt)) {
      const end = source.indexOf(']]>', lt + 9)
      const text = source.slice(lt + 9, end === -1 ? n : end)
      if (text !== '') tokens.push({ type: 'text', text })
      i = end === -1 ? n : end + 3
    } else if (source.startsWith('<!', lt) || source.startsWith('<?', lt)) {
      const end = source.indexOf('>', lt + 2)
      i = end === -1 ? n : end + 1
    } else if (source.startsWith('</', lt)) {
      const end = source.indexOf('>', lt + 2)
      tokens.push({ type: 'close', name: localName(source.slice(lt + 2, end === -1 ? n : end).trim()) })
      i = end === -1 ? n : end + 1
    } else {
      const tag = readTag(source, lt)
      if (!tag) {
        // 不是标签的 "<"（比如正文里的"a < b"），当文字
        pushText('<')
        i = lt + 1
        continue
      }
      tokens.push({ type: 'open', name: tag.name, attrs: tag.attrs, selfClosing: tag.selfClosing })
      i = tag.end
      if (RAW_TEXT.has(tag.name) && !tag.selfClosing) {
        const close = source.toLowerCase().indexOf(`</${tag.name}`, i)
        i = close === -1 ? n : close
      }
    }
  }
  return tokens
}

function localName(name: string): string {
  const lower = name.toLowerCase()
  const colon = lower.lastIndexOf(':')
  return colon === -1 ? lower : lower.slice(colon + 1)
}

interface Tag {
  name: string
  attrs: Record<string, string>
  selfClosing: boolean
  /** 标签后面的位置 */
  end: number
}

function readTag(s: string, lt: number): Tag | null {
  let i = lt + 1
  const nameMatch = /^[A-Za-z_][\w:.-]*/.exec(s.slice(i, i + 200))
  if (!nameMatch) return null
  const name = localName(nameMatch[0])
  i += nameMatch[0].length
  const attrs: Record<string, string> = {}
  const n = s.length
  while (i < n) {
    while (i < n && /\s/.test(s.charAt(i))) i++
    const ch = s.charAt(i)
    if (ch === '>') return { name, attrs, selfClosing: false, end: i + 1 }
    if (ch === '/' && s.charAt(i + 1) === '>') return { name, attrs, selfClosing: true, end: i + 2 }
    const attrMatch = /^[^\s=/>]+/.exec(s.slice(i, i + 200))
    if (!attrMatch) {
      i++
      continue
    }
    const attrName = attrMatch[0].toLowerCase()
    i += attrMatch[0].length
    while (i < n && /\s/.test(s.charAt(i))) i++
    if (s.charAt(i) !== '=') {
      attrs[attrName] = ''
      continue
    }
    i++
    while (i < n && /\s/.test(s.charAt(i))) i++
    const quote = s.charAt(i)
    let value: string
    if (quote === '"' || quote === "'") {
      const end = s.indexOf(quote, i + 1)
      value = s.slice(i + 1, end === -1 ? n : end)
      i = end === -1 ? n : end + 1
    } else {
      const m = /^[^\s>]*/.exec(s.slice(i))!
      value = m[0].endsWith('/') && s.charAt(i + m[0].length) === '>' ? m[0].slice(0, -1) : m[0]
      i += value.length
    }
    attrs[attrName] = decodeEntities(value)
  }
  return { name, attrs, selfClosing: false, end: n }
}

/** 常见的 HTML 字符实体；XML 自己的五个也在里面 */
const NAMED: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: '\u00a0',
  ensp: '\u2002',
  emsp: '\u2003',
  thinsp: '\u2009',
  zwnj: '\u200c',
  zwj: '\u200d',
  shy: '\u00ad',
  hellip: '\u2026',
  mdash: '\u2014',
  ndash: '\u2013',
  lsquo: '\u2018',
  rsquo: '\u2019',
  ldquo: '\u201c',
  rdquo: '\u201d',
  laquo: '\u00ab',
  raquo: '\u00bb',
  middot: '\u00b7',
  bull: '\u2022',
  times: '\u00d7',
  copy: '\u00a9',
  reg: '\u00ae',
  trade: '\u2122',
}

/** &amp; &#20013; &#x4e2d; 这类换成字；认不出的原样留着 */
export function decodeEntities(text: string): string {
  if (!text.includes('&')) return text
  return text.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (whole, body: string) => {
    if (body.startsWith('#')) {
      const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10)
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole
    }
    return NAMED[body] ?? NAMED[body.toLowerCase()] ?? whole
  })
}
