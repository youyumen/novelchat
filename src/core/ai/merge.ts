import type { CharacterRef, MessageDraft, Unit } from '../model'
import { endsSentence, splitLongNarration } from '../parse/longNarration'
import { PAIRS, renderUnit } from '../parse/units'
import { PROTAGONIST } from './prompt'
import type { AiResult } from './protocol'

/** 对白气泡不带引号：AI 改过的对白文字如果整个包在一对引号里，去掉这对引号 */
function unwrapQuotes(text: string): string {
  const open = text.charAt(0)
  const close = PAIRS[open]
  if (close === undefined || text.length < 2 || !text.endsWith(close)) return text
  const inner = text.slice(1, -1)
  return inner.includes(open) || inner.includes(close) ? text : inner
}

export interface MergeOutput {
  messages: MessageDraft[]
  /** 这一批新出现的人物 */
  newCharacters: CharacterRef[]
  /** 已有人物改了名字或加了别名的，给出完整的名字和别名列表 */
  characterUpdates: { id: string; name: string; aliases: string[] }[]
}

/** 把通过检查的一批 AI 返回变成消息草稿（设计文档 6.4"合并"）。不改传进来的 characters。 */
export function mergeResult(units: Unit[], result: AiResult, characters: CharacterRef[], newId: () => string): MergeOutput {
  const narrator = characters.find((c) => c.isNarrator)
  if (!narrator) throw new Error('缺少旁白')

  const people = characters.filter((c) => !c.isNarrator).map((c) => ({ ...c, aliases: [...c.aliases] }))
  const before = new Map(people.map((c) => [c.id, { name: c.name, aliasCount: c.aliases.length }]))
  const newCharacters: CharacterRef[] = []
  const byName = (name: string) => people.find((c) => c.name === name)
  const byAlias = (name: string) => people.find((c) => c.aliases.includes(name))
  const lookup = (name: string) => byName(name) ?? byAlias(name)

  for (const ac of result.characters) {
    const names = [ac.name, ...ac.aliases]
    // 先认原名；再看 AI 给的名字是不是谁的别名。只是别名撞上别人的别名（"大哥""师父"这种称呼）不算同一个人：
    // 拿不准时宁可分成两个人（第二版能手动合并），不把两个人并成一个（并了拆不开）
    const found = names.map(byName).find((c) => c !== undefined) ?? byAlias(ac.name)
    const target: CharacterRef = found ?? { id: newId(), name: ac.name, aliases: [], isNarrator: false }
    if (!found && ac.title) target.titleName = ac.name
    for (const n of names) if (lookup(n) === undefined && n !== target.name && !target.aliases.includes(n)) target.aliases.push(n) // 别人已经有的名字不能拿走
    if (!found) {
      people.push(target)
      newCharacters.push(target)
    }
  }
  // "主角"是 AI 看不出第一人称的"我"叫什么时的临时叫法，"少年""老者"这种是还不知道名字时的称呼（第一次出场时 AI 标了 title）：
  // 有了真名（别名）就改用真名，原来的叫法留作别名，AI 以后这么写也认得。改过一次，名字不再是那个称呼，就不会再改
  for (const c of people) {
    const placeholder = c.name === PROTAGONIST || (c.titleName !== undefined && c.name === c.titleName)
    if (!placeholder || c.aliases.length === 0) continue
    const [realName, ...rest] = c.aliases
    c.aliases = [c.name, ...rest]
    c.name = realName!
  }
  const characterUpdates = people
    .filter((c) => {
      const old = before.get(c.id)
      return old !== undefined && (c.name !== old.name || c.aliases.length !== old.aliasCount)
    })
    .map((c) => ({ id: c.id, name: c.name, aliases: c.aliases }))

  const byId = new Map(units.map((u) => [u.id, u]))
  /** 原文拼起来；跨段的地方换行 */
  const textOf = (ids: number[], withMarks: boolean) =>
    ids
      .map((id, i) => {
        const unit = byId.get(id)!
        const newPara = i > 0 && byId.get(ids[i - 1]!)!.para !== unit.para
        return (newPara ? '\n' : '') + renderUnit(unit, withMarks)
      })
      .join('')

  const messages: MessageDraft[] = []
  /** 还没发出去的旁白：后面同一段的旁白可能要拼上来 */
  let pending: { unitIds: number[]; text: string; lastPara: number } | null = null
  const flushNarration = () => {
    if (pending === null) return
    for (const text of splitLongNarration(pending.text)) {
      messages.push({ unitIds: [...pending.unitIds], kind: 'narration', text, speakerId: narrator.id })
    }
    pending = null
  }
  const paraOf = (id: number) => byId.get(id)!.para

  for (const m of result.messages) {
    const unitIds = [...m.u, ...(m.a ?? [])].sort((a, b) => a - b)
    if (m.k === 'n') {
      const text = m.t ?? textOf(m.u, true)
      const lastPara = paraOf(unitIds[unitIds.length - 1]!)
      // AI 有时把一句话从引用的词那里拆成两条旁白。同一段里紧挨着、前一条又没说完一句话的，拼回去
      if (pending !== null && pending.lastPara === paraOf(unitIds[0]!) && !endsSentence(pending.text)) {
        pending = { unitIds: [...new Set([...pending.unitIds, ...unitIds])].sort((a, b) => a - b), text: pending.text + text, lastPara }
      } else {
        flushNarration()
        pending = { unitIds, text, lastPara }
      }
      continue
    }
    flushNarration()
    const draft: MessageDraft = {
      unitIds,
      kind: m.k === 'd' ? 'dialogue' : 'action',
      text: m.t !== undefined ? (m.k === 'd' ? unwrapQuotes(m.t) : m.t) : textOf(m.u, m.k === 'm'), // 只有对白不带引号：气泡本身就是引号
      speakerId: m.s === undefined ? null : (lookup(m.s)?.id ?? null),
    }
    if (m.a !== undefined) draft.action = m.at ?? textOf(m.a, true)
    messages.push(draft)
  }
  flushNarration()

  return { messages, newCharacters, characterUpdates }
}
