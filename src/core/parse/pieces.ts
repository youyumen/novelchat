import type { Unit } from '../model'
import { QUOTE_GOES_ON, splitSentences } from './longNarration'
import { groupByPara, PAIRS, renderUnit } from './units'

/**
 * 交给 AI 之前，把原文小块再切成一句一句（设计文档 6.2，2026-12-24）：
 * - 单独说出来的话（引号里的）是一句，引号外面每句话一句。一段里写景、动作、想法混着写时，AI 才能一句一句分给不同的人。
 * - 句子里引用的词（这叫“正义”）不切断，和整句在一起。
 * - 一对引号跨了几段的（信、咒语、一长段话），中间几段也算引号里的话。
 * 每句重新编号，只在问 AI 时用；units 记着它在原文的哪几个小块里，存下的消息用的还是原文小块的编号，所以以前存的不受影响。
 * 传一整章的小块（不含插图），同一章每次切出来都一样。
 */
export function splitPieces(units: Unit[]): Unit[] {
  const paras = groupByPara(units).map((para) => para.map(itemOf))
  paras.forEach((_, i) => closeLater(paras, i))
  const pieces: Unit[] = []
  for (const items of paras) for (const piece of splitItems(items)) pieces.push({ id: pieces.length + 1, ...piece })
  return pieces
}

/** 这几个小块切成的句子。小块按整段取，一句不会一半在里面一半在外面 */
export function piecesOf(pieces: Unit[], unitIds: number[]): Unit[] {
  const wanted = new Set(unitIds)
  return pieces.filter((p) => p.units!.some((id) => wanted.has(id)))
}

/** 切之前的一截：引号里的或者引号外的 */
type Item = Omit<Unit, 'id'> & { units: number[] }

const itemOf = ({ id, ...rest }: Unit): Item => ({ ...rest, units: [id] })
const render = (item: Item): string => renderUnit({ id: 0, ...item }, true)

/** 引号到段尾还没闭合时，往后最多找这么多段、这么多字 */
const MAX_OPEN_PARAS = 80
const MAX_OPEN_CHARS = 4000

/**
 * 第 at 段最后的引号没闭合：后面某一段在新的左引号之前先出现右引号，那中间的都是引号里的话。
 * 每段开头都重新写左引号的、漏写了右引号的不算，照原来的切。直引号前后一样，分不清，也不算。
 */
function closeLater(paras: Item[][], at: number): void {
  const last = paras[at]![paras[at]!.length - 1]
  const open = last?.open
  if (!last?.quoted || last.close !== undefined || open === undefined) return
  const close = PAIRS[open]
  if (close === undefined || close === open) return
  let length = 0
  for (let i = at + 1; i < paras.length && i <= at + MAX_OPEN_PARAS && length <= MAX_OPEN_CHARS; i++) {
    const text = paras[i]!.map(render).join('')
    const end = text.indexOf(close)
    const reopened = text.indexOf(open)
    if (reopened !== -1 && (end === -1 || reopened < end)) return
    length += text.length
    if (end === -1) continue
    last.close = close
    for (let j = at + 1; j < i; j++) paras[j] = [quoteAll(paras[j]!, open, close)]
    paras[i] = cutAt(paras[i]!, end, open, close)
    return
  }
}

/** 整段都是引号里的话 */
function quoteAll(items: Item[], open: string, close: string): Item {
  return { para: items[0]!.para, text: items.map(render).join(''), quoted: true, open, close, units: items.flatMap((x) => x.units) }
}

/** 这一段第 end 个字是右引号：前面是引号里的话，后面照常 */
function cutAt(items: Item[], end: number, open: string, close: string): Item[] {
  const inside: Item[] = []
  const after: Item[] = []
  let at = 0
  for (const item of items) {
    const text = render(item)
    if (at + text.length <= end) inside.push(item)
    else if (at > end) after.push(item)
    else {
      // 右引号一定在引号外的那截里：在引号里的话，前面就有左引号了，或者是里面套的另一种引号
      const plain = (part: string): Item => ({ para: item.para, text: part, quoted: false, units: item.units })
      if (end > at) inside.push(plain(text.slice(0, end - at)))
      if (end + 1 < at + text.length) after.push(plain(text.slice(end + 1 - at)))
    }
    at += text.length
  }
  return inside.length === 0 ? after : [quoteAll(inside, open, close), ...after]
}

/** 引号里说完了一句话，或者话没说完被打断 */
const SPOKEN = /[。！？!?…～~—─，,]$/
/** 引号后面接着这些，就是句子里引用的词："「…」之类的话""「啪」地一声" */
const AFTER_WORD = /^(?:的(?!确)|地(?![上下面方])|之[类流称名间]|这[句话番个些种类点一两三几样部行名]|那[句番种类一]|[一两二三四五几][个]?字|一[词类]|[和与及或等、])/
/** 引号前面是说话的动词：他说“好” */
const SAYS = /(?:[说道问答喊叫嚷骂吼念唱劝喝叹哼语想写]|嘀咕|嘟囔|回应|开口|重复|补充|解释|表示)(?:着|了|过|出|声|一声|了一声|了句|了一句|一句|道)?$/
/** 引号前面是起名字的说法：这片荒原叫“断魂原” */
const NAMES = /(?:叫|叫做|叫作|称|称为|称作|写着)$/

/** 引号里的是不是句子里引用的词（他说这叫“正义”），不是单独说出来的话。拿不准的算说出来的话，交给 AI 判断 */
function isQuotedWord(text: string, before: string, after: string): boolean {
  const prev = before.trimEnd()
  const plainBefore = prev !== '' && !/[\p{P}\p{S}]$/u.test(prev)
  if (SPOKEN.test(text)) return QUOTE_GOES_ON.test(after) || (plainBefore && !SAYS.test(prev) && /^[^\p{P}\p{S}\s]/u.test(after))
  if (AFTER_WORD.test(after) || prev.endsWith('、')) return true
  if (!plainBefore) return false
  return !SAYS.test(prev) || (NAMES.test(prev) && !/\p{P}/u.test(text))
}

/** 紧跟在引号后面的标点 */
const LEADING_PUNCT = /^[，。、；：！？…—─～,.;:!?\s]+/
const hasWords = (text: string) => /[^\p{P}\p{S}\p{Z}\s]/u.test(text)

/** 一段切成一句一句 */
function splitItems(items: Item[]): Item[] {
  const out: Item[] = []
  /** 两句单独说出来的话中间的字：引号外的，加上引用的词 */
  let run: Item[] = []
  const flush = () => {
    const last: Item | undefined = out[out.length - 1]
    out.push(...splitRun(run, last?.quoted ? last : undefined))
    run = []
  }
  items.forEach((item, i) => {
    const before = items.slice(0, i).map(render).join('')
    const after = items.slice(i + 1).map(render).join('')
    // 几个引号挨着写的（写着“当归”“黄芪”），前一个是引用的词，后一个也是
    const last: Item | undefined = run[run.length - 1]
    const listed = last?.quoted === true && last === items[i - 1] && !SPOKEN.test(item.text)
    if (!item.quoted || listed || isQuotedWord(item.text, before, after)) {
      run.push(item)
      return
    }
    flush()
    out.push(item)
  })
  flush()
  return out
}

/** 引号外的一截切成句子。quote：前面紧挨着的那句引号里的话，开头的标点归它 */
function splitRun(run: Item[], quote: Item | undefined): Item[] {
  let text = run.map(render).join('')
  if (text.trim() === '') return []
  let skip = 0
  const lead = quote ? LEADING_PUNCT.exec(text)?.[0] : undefined
  if (quote && lead !== undefined) {
    quote.tail = lead.trim()
    skip = lead.length
    text = text.slice(skip)
    if (text === '') return []
  }

  /** 从第几个字到第几个字；只有标点的归前一句 */
  const cuts: { from: number; to: number }[] = []
  let at = skip
  for (const sentence of splitSentences(text)) {
    const to = at + sentence.length
    const last: { from: number; to: number } | undefined = cuts[cuts.length - 1]
    if (last && !hasWords(sentence)) last.to = to
    else cuts.push({ from: at, to })
    at = to
  }
  const whole = run.map(render).join('')
  return cuts.map(({ from, to }) => {
    const units: number[] = []
    let start = 0
    for (const item of run) {
      const end = start + render(item).length
      if (start < to && end > from) units.push(...item.units)
      start = end
    }
    return { para: run[0]!.para, text: whole.slice(from, to), quoted: false, units: [...new Set(units)] }
  })
}
