export interface AiCharacter {
  name: string
  aliases: string[]
  /** name 只是称呼（少年、老者），不是真名；只在第一次出场时有用（2026-12-12） */
  title?: true
}

export interface AiMessage {
  /** 这条消息用到的小块 */
  u: number[]
  /** n 旁白，d 对白，m 人物单独发的括号消息 */
  k: 'n' | 'd' | 'm'
  /** 说话人；对白没有就是"某人" */
  s?: string
  /** 附在对白后面的动作小块 */
  a?: number[]
  /** 改过的消息文字；没改就不给 */
  t?: string
  /** 改过的动作文字；没改就不给 */
  at?: string
}

export interface AiResult {
  characters: AiCharacter[]
  messages: AiMessage[]
}

export type ParseResult = { ok: true; value: AiResult } | { ok: false; reason: string }

const fail = (reason: string): ParseResult => ({ ok: false, reason })
const isKind = (x: unknown): x is AiMessage['k'] => x === 'n' || x === 'd' || x === 'm'
const isText = (x: unknown): x is string => typeof x === 'string' && x.length > 0
const isIds = (x: unknown): x is number[] => Array.isArray(x) && x.length > 0 && x.every((n) => Number.isInteger(n))
const asRecord = (x: unknown): Record<string, unknown> | null =>
  typeof x === 'object' && x !== null && !Array.isArray(x) ? (x as Record<string, unknown>) : null

export function parseAiResult(raw: string): ParseResult {
  const data = parseJson(raw)
  if (data === undefined) return fail('AI 返回的不是 JSON')
  const obj = asRecord(data)
  if (!obj) return fail('AI 返回的格式不对')

  const rawCharacters = obj.characters ?? []
  if (!Array.isArray(rawCharacters)) return fail('characters 不是列表')
  const characters: AiCharacter[] = []
  for (const item of rawCharacters) {
    const c = asRecord(item)
    if (!c || !isText(c.name)) return fail('有人物没有名字')
    const aliases = Array.isArray(c.aliases) ? c.aliases.filter(isText) : []
    // title 只认 true，别的值当没写，不算不合格
    characters.push(c.title === true ? { name: c.name as string, aliases, title: true } : { name: c.name as string, aliases })
  }

  if (!Array.isArray(obj.messages)) return fail('没有 messages')
  const messages: AiMessage[] = []
  for (const [i, item] of obj.messages.entries()) {
    const m = asRecord(item)
    const where = `第 ${i + 1} 条消息`
    if (!m || !isIds(m.u)) return fail(`${where}的 u 不对`)
    if (!isKind(m.k)) return fail(`${where}的 k 不对`)
    // 值是 null 的字段当成没给
    const s = m.s ?? undefined
    const a = m.a ?? undefined
    const t = m.t ?? undefined
    const at = m.at ?? undefined
    if (s !== undefined && !isText(s)) return fail(`${where}的 s 不对`)
    if (a !== undefined && !isIds(a)) return fail(`${where}的 a 不对`)
    if (t !== undefined && !isText(t)) return fail(`${where}的 t 不对`)
    if (at !== undefined && !isText(at)) return fail(`${where}的 at 不对`)
    if (a !== undefined && m.k !== 'd') return fail(`${where}不是对白，不能带动作`)
    if (at !== undefined && a === undefined) return fail(`${where}有 at 没有 a`)
    if (m.k === 'm' && s === undefined) return fail(`${where}是括号消息，但没有说话人`)

    // 上面已经逐个检查过，这里直接按类型取
    const msg: AiMessage = { u: m.u as number[], k: m.k as AiMessage['k'] }
    if (m.k !== 'n' && s !== undefined) msg.s = s as string
    if (a !== undefined) msg.a = a as number[]
    if (t !== undefined) msg.t = t as string
    if (at !== undefined) msg.at = at as string
    messages.push(msg)
  }
  return { ok: true, value: { characters, messages } }
}

/** 去掉代码块标记后解析；不行的话，取第一个 { 到最后一个 } 之间的部分再试。都不行返回 undefined */
function parseJson(raw: string): unknown {
  const body = raw.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const start = body.indexOf('{')
  const end = body.lastIndexOf('}')
  const candidates = start !== -1 && end > start ? [body, body.slice(start, end + 1)] : [body]
  for (const text of candidates) {
    try {
      return JSON.parse(text) as unknown
    } catch {
      // 试下一种
    }
  }
  return undefined
}
