import type { Unit } from '../model'

/** 左引号 → 右引号 */
export const PAIRS: Partial<Record<string, string>> = { '“': '”', '「': '」', '『': '』', '"': '"' }

/** 把一章的正文（段落用 \n 连接）切成编号的小块 */
export function splitUnits(chapterText: string): Unit[] {
  const units: Unit[] = []
  chapterText.split('\n').forEach((para, paraIndex) => {
    units.push(...splitParagraph(para, paraIndex, units.length + 1))
  })
  return units
}

function splitParagraph(para: string, paraIndex: number, startId: number): Unit[] {
  const units: Unit[] = []
  let plain = ''
  const flushPlain = () => {
    if (plain.trim() !== '') units.push({ id: startId + units.length, para: paraIndex, text: plain, quoted: false })
    plain = ''
  }
  let i = 0
  while (i < para.length) {
    const ch = para.charAt(i)
    const close = PAIRS[ch]
    if (close === undefined) {
      plain += ch
      i++
      continue
    }
    flushPlain()
    const end = para.indexOf(close, i + 1)
    const inner = end === -1 ? para.slice(i + 1) : para.slice(i + 1, end)
    if (inner.trim() !== '') {
      const unit: Unit = { id: startId + units.length, para: paraIndex, text: inner, quoted: true, open: ch }
      if (end !== -1) unit.close = close
      units.push(unit)
    }
    i = end === -1 ? para.length : end + 1
  }
  flushPlain()
  return units
}

/** 小块的文字；withMarks 为 true 时，引号块带上原来的引号（旁白、按原文发时用） */
export function renderUnit(unit: Unit, withMarks: boolean): string {
  if (!unit.quoted || !withMarks) return unit.text
  return `${unit.open ?? ''}${unit.text}${unit.close ?? ''}${unit.tail ?? ''}`
}

/** 按段分组，保持原来的顺序 */
export function groupByPara(units: Unit[]): Unit[][] {
  const groups: Unit[][] = []
  for (const u of units) {
    const last: Unit[] | undefined = groups[groups.length - 1]
    if (last && last[0]!.para === u.para) last.push(u)
    else groups.push([u])
  }
  return groups
}
