import type { CharacterRef, MessageDraft, Unit } from '../model'
import { endsSentence, splitLongNarration } from '../parse/longNarration'
import { PAIRS, renderUnit } from '../parse/units'
import { narrationPerson, PROTAGONIST } from './prompt'
import type { AiCharacter, AiMessage, AiResult } from './protocol'
import { stripPunct } from './validate'

/** 对白气泡不带引号：AI 改过的对白文字如果整个包在一对引号里，去掉这对引号 */
function unwrapQuotes(text: string): string {
  const open = text.charAt(0)
  const close = PAIRS[open]
  if (close === undefined || text.length < 2 || !text.endsWith(close)) return text
  const inner = text.slice(1, -1)
  return inner.includes(open) || inner.includes(close) ? text : inner
}

/** 名字、代词后面跟着这些字，就不是"谁做了什么"的开头（他的手、陈默和老周、他们），去掉会不通 */
const NOT_SUBJECT = /^[的之们俩和跟与同及、家人妈]/

/** 括号里开头的人名、代词去掉：气泡上已经有名字了（需求 REC-02、REC-17）。isMe：这个人就是叙述里的"我" */
function dropLeadingName(text: string, names: string[], isMe: boolean): string {
  const mentioned = names.some((n) => text.includes(n))
  // 后面还写了他的名字时，开头的"他""她"多半是别人
  const heads = mentioned ? [...names].sort((a, b) => b.length - a.length) : ['他', '她', ...(isMe ? ['我'] : [])]
  const head = heads.find((n) => text.startsWith(n))
  if (head === undefined) return text
  const rest = text.slice(head.length)
  return NOT_SUBJECT.test(rest) || stripPunct(rest) === '' ? text : rest.replace(/^[，,\s]+/, '')
}

/** 只说明谁在说话、没有别的描写的提示语 */
const TAG = '(?:又|便|就|也|才|接着|继续)?(?:说道|问道|答道|回答道?|开口[道说]?|[说道问答])'
const ONLY_TAG = new RegExp(`^(?:那人|这人|对方|来人)?${TAG}$`)
const LAST_TAG = new RegExp(`[，,]${TAG}$`)

/** 挨着对白的括号：末尾引出下文的标点、"，说道"去掉；只剩提示语的返回空的（需求 REC-02） */
function dropTag(text: string): string {
  const body = text.trim().replace(/[：:，,、；;—\s]+$/, '')
  return ONLY_TAG.test(stripPunct(body)) ? '' : body.replace(LAST_TAG, '')
}

export interface MergeOutput {
  messages: MessageDraft[]
  /** 这一批新出现的人物 */
  newCharacters: CharacterRef[]
  /** 已有人物改了名字或加了别名的，给出完整的名字和别名列表 */
  characterUpdates: { id: string; name: string; aliases: string[] }[]
}

/** 代词不能当别名：AI 会写"我"是主角的别名，换了别人当"我"的章节就会认错人 */
const isPronoun = (name: string) => /^[我你您他她它咱俺]们?$/.test(name)

/** 换个名字，原来的留作别名，AI 以后那么写也认得 */
function rename(c: CharacterRef, name: string): void {
  c.aliases = [c.name, ...c.aliases.filter((n) => n !== name)]
  c.name = name
}

/** AI 返回的人物合并进已有的人物表。people 是合并以后的全部人物（不含旁白）。不改传进来的 characters */
export function mergeCharacters(
  found: AiCharacter[],
  characters: CharacterRef[],
  newId: () => string,
): Omit<MergeOutput, 'messages'> & { people: CharacterRef[] } {
  const people = characters.filter((c) => !c.isNarrator).map((c) => ({ ...c, aliases: c.aliases.filter((n) => !isPronoun(n)) }))
  const before = new Map(people.map((c) => [c.id, { name: c.name, aliasCount: c.aliases.length }]))
  const newCharacters: CharacterRef[] = []
  const byName = (name: string) => people.find((c) => c.name === name)
  const byAlias = (name: string) => people.find((c) => c.aliases.includes(name))
  const lookup = (name: string) => byName(name) ?? byAlias(name)

  for (const ac of found) {
    const names = [ac.name, ...ac.aliases.filter((n) => !isPronoun(n))]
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
  for (const c of people) {
    // "主角"是 AI 看不出第一人称的"我"叫什么时的临时叫法，"少年""老者"这种是还不知道名字时的称呼（第一次出场时 AI 标了 title）：
    // 有了真名（别名）就改用真名。改过一次，名字不再是那个称呼，就不会再改
    const placeholder = c.name === PROTAGONIST || (c.titleName !== undefined && c.name === c.titleName)
    if (placeholder && c.aliases.length > 0) rename(c, c.aliases[0]!)
    // 外国人的全名（夏洛克・福尔摩斯）太长，换成平时叫的那一截：别名里和其中一截一样的
    const parts = c.name.split(/[・·•‧･]/)
    const short = c.aliases.find((n) => parts.length > 1 && parts.includes(n))
    if (short !== undefined) rename(c, short)
  }
  const characterUpdates = people
    .filter((c) => {
      const old = before.get(c.id)
      return old !== undefined && (c.name !== old.name || c.aliases.length !== old.aliasCount)
    })
    .map((c) => ({ id: c.id, name: c.name, aliases: c.aliases }))
  return { people, newCharacters, characterUpdates }
}

/** 紧挨着他自己的对白、不超过这么多字的动作，附在对白后面（需求 REC-03）；更长的单独一条 */
const MAX_ATTACHED = 20

/** 一条消息，拼接、附动作、拆长之前的样子 */
interface Part extends Omit<MessageDraft, 'unitIds' | 'action'> {
  /** 用到的句子，从小到大 */
  ids: number[]
  /** 引号里说出来的话 */
  spoken: boolean
  /** 文字用的是原文（AI 没改过），不是说出来的话：同一段里挨着的可以拼成一条 */
  joins: boolean
  /** 附在对白后面的动作；before：原文里写在这句话前面 */
  action?: { text: string; before: boolean }
}

const firstOf = (part: Part) => part.ids[0]!
const lastOf = (part: Part) => part.ids[part.ids.length - 1]!

/**
 * 把通过检查的一批 AI 返回变成消息草稿（设计文档 6.4"合并"）。不改传进来的 characters。
 * units：交给 AI 的句子（parse/pieces.ts）；存下的消息记原文小块的编号。
 */
export function mergeResult(units: Unit[], result: AiResult, characters: CharacterRef[], newId: () => string): MergeOutput {
  const narrator = characters.find((c) => c.isNarrator)
  if (!narrator) throw new Error('缺少旁白')

  const { people, newCharacters, characterUpdates } = mergeCharacters(result.characters, characters, newId)
  const lookup = (name: string) => people.find((c) => c.name === name) ?? people.find((c) => c.aliases.includes(name))
  const speakerOf = (m: AiMessage) => (m.s === undefined ? undefined : lookup(m.s))

  const byId = new Map(units.map((u) => [u.id, u]))
  const paraOf = (id: number) => byId.get(id)!.para
  /** 几句的文字拼起来；跨段的地方换行 */
  const textOf = (ids: number[], render: (unit: Unit) => string) =>
    ids.map((id, i) => (i > 0 && paraOf(ids[i - 1]!) !== paraOf(id) ? '\n' : '') + render(byId.get(id)!)).join('')
  const asWritten = (unit: Unit) => renderUnit(unit, true)
  const isSpoken = (m: AiMessage) => m.k === 'd' && m.u.every((id) => byId.get(id)!.quoted)
  const isThought = (m: AiMessage) => m.k === 'd' && !isSpoken(m)

  /** 第三人称的叙述被当成了他说的话（陆寻眼睛一亮，技能书？）：写着他自己的名字，或者开头是"他""她" */
  const third = narrationPerson(units) === 'third'
  const isAboutSelf = (m: AiMessage, speaker: CharacterRef | undefined) => {
    if (!third || !speaker || !isThought(m) || m.t !== undefined) return false
    const text = textOf(m.u, asWritten)
    return /^[他她]/.test(text) || [speaker.name, ...speaker.aliases].some((n) => text.includes(n))
  }

  /** 叙述里的"我"是谁：心里的话里说"我"的人（换了视角的一批里可能不止一个） */
  const me = new Set(result.messages.filter((m) => isThought(m) && textOf(m.u, asWritten).includes('我')).map((m) => speakerOf(m)?.id))
  /** 括号里的原文：每句开头去掉他自己的名字 */
  const actionText = (ids: number[], speaker: CharacterRef | undefined) =>
    textOf(ids, (unit) => (speaker ? dropLeadingName(asWritten(unit), [speaker.name, ...speaker.aliases], me.has(speaker.id)) : asWritten(unit)))

  const partOf = (m: AiMessage): Part => {
    const own = m.t === undefined // 用原文
    if (m.k === 'n') return { ids: m.u, kind: 'narration', text: m.t ?? textOf(m.u, asWritten), speakerId: narrator.id, spoken: false, joins: own }
    const speaker = speakerOf(m)
    const base = { ids: m.u, speakerId: speaker?.id ?? null, spoken: isSpoken(m) }
    if (m.k === 'm' || isAboutSelf(m, speaker)) return { ...base, kind: 'action', text: m.t ?? actionText(m.u, speaker), joins: own }
    // 引号里的话不带引号：气泡本身就是引号。心里的话里引用的词（引号外的字也在这条里）留着引号
    const text = m.t === undefined ? textOf(m.u, (unit) => renderUnit(unit, !base.spoken)) : unwrapQuotes(m.t)
    return { ...base, kind: 'dialogue', text, joins: own && !base.spoken }
  }

  /** 同一段里挨着的：同一个人的叙述拼成一条；一句话被引用的话隔开、AI 分成了几条的，后面的跟着前一条 */
  const joined: Part[] = []
  for (const m of result.messages) {
    const part = partOf(m)
    const last: Part | undefined = joined[joined.length - 1]
    if (last?.joins && part.joins && paraOf(lastOf(last)) === paraOf(firstOf(part))) {
      const same = last.kind === part.kind && last.speakerId === part.speakerId
      const unfinished = last.kind !== 'dialogue' && part.kind !== 'dialogue' && !endsSentence(last.text)
      if (same || unfinished) {
        const text = same ? part.text : textOf(part.ids, asWritten) // 归了别人的那几句不去名字
        joined[joined.length - 1] = { ...last, ids: [...new Set([...last.ids, ...part.ids])], text: last.text + text }
        continue
      }
    }
    joined.push(part)
  }

  /** 动作附到这句话后面；不是同一个人紧挨着说的、这句话已经有动作了，就不附，返回 false */
  const attach = (part: Part, speech: Part | undefined): boolean => {
    if (!speech?.spoken || speech.speakerId === null || speech.speakerId !== part.speakerId || speech.action) return false
    const before = firstOf(part) < firstOf(speech)
    const gap = before ? firstOf(speech) - lastOf(part) : firstOf(part) - lastOf(speech)
    if (gap !== 1 || paraOf(firstOf(speech)) !== paraOf(firstOf(part))) return false // 中间的提示语删掉了，不算紧挨着
    speech.action = { text: part.text, before }
    speech.ids = [...speech.ids, ...part.ids].sort((a, b) => a - b)
    return true
  }
  const parts: Part[] = []
  joined.forEach((part, i) => {
    if (part.kind === 'action') {
      const [prev, next] = [joined[i - 1], joined[i + 1]]
      const [ended, leadsIn] = [endsSentence(part.text), /[：:]\s*$/.test(part.text)]
      const text = dropTag(part.text)
      if (text === '' && (prev?.kind === 'dialogue' || next?.kind === 'dialogue')) return
      if (text !== '') part.text = text
      if (stripPunct(text).length <= MAX_ATTACHED) {
        // “走吧。”他站起身来。跟着前面的话；他笑了笑：“走吧。”跟着后面的话。自己是完整一句、写在话前面的（他推开门。“走吧。”）单独一条
        if (leadsIn && attach(part, next)) return
        if (attach(part, prev)) return
        if (!ended && attach(part, next)) return
      }
    }
    parts.push(part)
  })

  const messages = parts.flatMap(({ ids, action, kind, text, speakerId }) => {
    const unitIds = [...new Set(ids.flatMap((id) => byId.get(id)!.units ?? [id]))].sort((a, b) => a - b)
    const texts = splitLongNarration(text)
    return texts.map((t, i): MessageDraft => {
      // 动作写在话前面的跟着第一条，写在后面的跟着最后一条
      const withAction = action !== undefined && i === (action.before ? 0 : texts.length - 1)
      return { unitIds: [...unitIds], kind, text: t, speakerId, ...(withAction ? { action: action.text } : {}) }
    })
  })
  return { messages, newCharacters, characterUpdates }
}
