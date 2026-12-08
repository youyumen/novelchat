import { DEFAULT_AI, type AiErrorKind, type AiSettings, type ChatMessage, type ChatResult } from '../../src/core/ai/chat'
import type { NovelDb } from '../../src/db/schema'
import { addCard } from '../../src/db/cards'
import type { PickedFile } from '../../src/engine/books'
import { splitBatches } from '../../src/core/ai/batches'
import { OBJECT_MARK } from '../../src/core/import/decode'
import type { EpubImage } from '../../src/core/import/epub'
import type { PreparedBook } from '../../src/core/import/prepare'
import { splitUnits } from '../../src/core/parse/units'
import { png } from '../core/epubFixtures'

export { freshDb } from '../db/fresh'

/** 假的文件选择结果 */
export function fileOf(name: string, text: string): PickedFile {
  const bytes = new TextEncoder().encode(text)
  return { name, size: bytes.length, arrayBuffer: async () => new Uint8Array(bytes).buffer }
}

/** 加一张有假 Key 的卡（计划 9），不然会停在"没填 Key" */
export const withKey = (db: NovelDb) => addCard(db, { ...DEFAULT_AI, apiKey: 'test-key' }, 0)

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

/** 插图在原文里的那一行（计划 12） */
export const imageLine = (no: number): string => `${OBJECT_MARK}${no}`

/** 一张 w × h 的假 PNG 插图 */
export const fakeImage = (no: number, width = 100, height = 50): EpubImage => ({ no, data: png(width, height), type: 'image/png', width, height })

/**
 * 假装读好了一本 epub：只有一章"第一章"，正文是 text（插图写成 imageLine）。
 * 传给 importBook 的 prepare（txt 解码会去掉插图的标记，没法用文件造）
 */
export function epubOf(text: string, images: EpubImage[]): () => PreparedBook {
  return () => ({
    chapters: [{ index: 0, title: '第一章', text, isPreface: false, batchCount: splitBatches(splitUnits(text)).length }],
    images,
  })
}
