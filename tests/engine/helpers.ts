import { DEFAULT_AI, type AiErrorKind, type AiSettings, type ChatMessage, type ChatResult } from '../../src/core/ai/chat'
import type { NovelDb } from '../../src/db/schema'
import { saveAiSettings } from '../../src/db/settings'
import type { PickedFile } from '../../src/engine/books'

export { freshDb } from '../db/fresh'

/** 假的文件选择结果 */
export function fileOf(name: string, text: string): PickedFile {
  const bytes = new TextEncoder().encode(text)
  return { name, size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer }
}

/** 存一个假 Key，不然会停在"没填 Key" */
export const withKey = (db: NovelDb) => saveAiSettings(db, { ...DEFAULT_AI, apiKey: 'test-key' })

export const okReply = (content: string, tokens = 10): ChatResult => ({ ok: true, content, tokens })

export const errReply = (kind: AiErrorKind, message?: string): ChatResult => ({
  ok: false,
  error: message === undefined ? { kind } : { kind, message },
})

/** 从请求里取出【原文】部分的每一块 */
export function outputLines(messages: ChatMessage[]): { id: number; text: string }[] {
  const user = messages.find((m) => m.role === 'user')?.content ?? ''
  const at = user.indexOf('【原文】')
  if (at === -1) return []
  return [...user.slice(at).matchAll(/^\[(\d+)\] (.*)$/gm)].map((m) => ({ id: Number(m[1]), text: m[2]! }))
}

/** 假 AI 的合格回复：带引号的块当对白（给了 speaker 就算他说的），其他块当旁白 */
export function plainReply(messages: ChatMessage[], speaker?: string): string {
  return JSON.stringify({
    characters: speaker === undefined ? [] : [{ name: speaker, aliases: [] }],
    messages: outputLines(messages).map(({ id, text }) =>
      /^[“「『"]/.test(text) ? { u: [id], k: 'd', ...(speaker === undefined ? {} : { s: speaker }) } : { u: [id], k: 'n' },
    ),
  })
}

/** 假 AI：按顺序给出准备好的回复，多调一次就报错 */
export function scripted(...replies: ((messages: ChatMessage[]) => ChatResult)[]) {
  const calls: ChatMessage[][] = []
  const chat = async (_ai: AiSettings, messages: ChatMessage[]): Promise<ChatResult> => {
    calls.push(messages)
    const next = replies[calls.length - 1]
    if (!next) throw new Error('多调了一次 AI')
    return next(messages)
  }
  return { calls, chat }
}

/** 10 段、每段约 500 字的正文：分成 2 批（第 1、2 段一批，第 3 到 10 段一批） */
export const TWO_BATCH_TEXT = Array.from({ length: 10 }, (_, i) => `第${i + 1}段${'字'.repeat(495)}。`).join('\n')
