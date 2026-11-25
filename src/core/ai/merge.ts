import type { CharacterRef, MessageDraft, Unit } from '../model'
import { splitLongNarration } from '../parse/longNarration'
import { renderUnit } from '../parse/units'
import type { AiResult } from './protocol'

export interface MergeOutput {
  messages: MessageDraft[]
  /** 这一批新出现的人物 */
  newCharacters: CharacterRef[]
  /** 已有人物加了别名的，给出完整的新别名列表 */
  aliasUpdates: { id: string; aliases: string[] }[]
}

/** 把通过检查的一批 AI 返回变成消息草稿（设计文档 6.4"合并"）。不改传进来的 characters。 */
export function mergeResult(units: Unit[], result: AiResult, characters: CharacterRef[], newId: () => string): MergeOutput {
  const narrator = characters.find((c) => c.isNarrator)
  if (!narrator) throw new Error('缺少旁白')

  const people = characters.filter((c) => !c.isNarrator).map((c) => ({ ...c, aliases: [...c.aliases] }))
  const aliasCount = new Map(people.map((c) => [c.id, c.aliases.length]))
  const newCharacters: CharacterRef[] = []
  const lookup = (name: string) => people.find((c) => c.name === name || c.aliases.includes(name))

  for (const ac of result.characters) {
    const names = [ac.name, ...ac.aliases]
    const found = names.map(lookup).find((c) => c !== undefined)
    if (found) {
      for (const n of names) if (lookup(n) === undefined) found.aliases.push(n) // 别人已经有的名字不能拿走
    } else {
      const created: CharacterRef = {
        id: newId(),
        name: ac.name,
        aliases: [...new Set(ac.aliases)].filter((a) => a !== ac.name),
        isNarrator: false,
      }
      people.push(created)
      newCharacters.push(created)
    }
  }
  const aliasUpdates = people
    .filter((c) => !newCharacters.includes(c) && c.aliases.length !== aliasCount.get(c.id))
    .map((c) => ({ id: c.id, aliases: c.aliases }))

  const byId = new Map(units.map((u) => [u.id, u]))
  const textOf = (ids: number[], withMarks: boolean) => ids.map((id) => renderUnit(byId.get(id)!, withMarks)).join('')

  const messages: MessageDraft[] = []
  for (const m of result.messages) {
    const unitIds = [...m.u, ...(m.a ?? [])].sort((a, b) => a - b)
    if (m.k === 'n') {
      for (const text of splitLongNarration(m.t ?? textOf(m.u, true))) {
        messages.push({ unitIds: [...unitIds], kind: 'narration', text, speakerId: narrator.id })
      }
      continue
    }
    const draft: MessageDraft = {
      unitIds,
      kind: m.k === 'd' ? 'dialogue' : 'action',
      text: m.t ?? textOf(m.u, m.k === 'm'), // 只有对白不带引号：气泡本身就是引号
      speakerId: m.s === undefined ? null : (lookup(m.s)?.id ?? null),
    }
    if (m.a !== undefined) draft.action = m.at ?? textOf(m.a, true)
    messages.push(draft)
  }

  return { messages, newCharacters, aliasUpdates }
}
