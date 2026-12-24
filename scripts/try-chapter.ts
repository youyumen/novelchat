/**
 * 用真实 AI 试跑一章或连着的几章，看识别效果。不进数据库；会花你 Key 里的钱。
 * 用法：npx tsx scripts/try-chapter.ts <txt 或 epub 文件> [第几章，从 0 数，比如 2 或 1-5；不填就是第一个正文章节]
 * 连着跑几章时，人物表一章章带下去，和 App 里一样。
 * Key 写在项目根目录的 .env.local（不进仓库），格式见 .env.example。
 * 结果写到 tests/private/out/：每章一个 .md（群聊的样子），一个 .raw.json（AI 的原始回复，以后改规则可以拿来重放，不用再花钱）。
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { basename, join } from 'node:path'
import { lengthOf, MAX_AI_BATCH_CHARS, splitBatches, unitsOfBatch } from '../src/core/ai/batches'
import { callChat, DEFAULT_AI, type AiSettings } from '../src/core/ai/chat'
import { buildRawFallback } from '../src/core/ai/fallback'
import { mergeCharacters, mergeResult } from '../src/core/ai/merge'
import { buildUserPrompt, SYSTEM_PROMPT } from '../src/core/ai/prompt'
import { readReply, recognize, type Ask } from '../src/core/ai/recognize'
import { prepareImport } from '../src/core/import/prepare'
import type { CharacterRef, MessageDraft, RawChapter } from '../src/core/model'
import { insertImages, splitImageUnits } from '../src/core/parse/images'
import { splitUnits } from '../src/core/parse/units'
import { fetchTransport } from '../src/platform/http'

/** 读 .env.local：每行 名字=值，# 开头是注释 */
function readEnv(path: string): Record<string, string> {
  if (!existsSync(path)) return {}
  const env: Record<string, string> = {}
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m) env[m[1]!] = m[2]!.replace(/^(['"])(.*)\1$/, '$2')
  }
  return env
}

function fail(message: string): never {
  console.error(message)
  process.exit(1)
}

/** 要跑的章节：不填是第一个正文章节；"3" 是一章；"1-5" 是连着的几章 */
function pickChapters(chapters: RawChapter[], arg: string | undefined): RawChapter[] {
  if (arg === undefined) {
    const first = chapters.find((c) => !c.isPreface) ?? chapters[0]
    return first ? [first] : []
  }
  const m = /^(\d+)(?:-(\d+))?$/.exec(arg)
  if (!m) fail(`看不懂"${arg}"，要写成 2 或 1-5`)
  const from = Number(m[1])
  const to = m[2] === undefined ? from : Number(m[2])
  const picked = chapters.slice(from, to + 1)
  if (picked.length === 0 || to < from) fail(`没有这些章（一共 ${chapters.length} 章，从 0 数）`)
  return picked
}

interface RawReply {
  batch: number
  attempt: number
  content: string
  tokens: number
  /** 没通过检查的原因（修好了的也写）；通过了就没有 */
  rejected?: string
}

async function main(): Promise<void> {
  const [file, chapterArg] = process.argv.slice(2)
  if (!file) fail('用法：npx tsx scripts/try-chapter.ts <txt 或 epub 文件> [第几章，从 0 数，比如 2 或 1-5]')
  const env = readEnv('.env.local')
  const ai: AiSettings = {
    baseUrl: env.NOVELCHAT_AI_BASE_URL || DEFAULT_AI.baseUrl,
    apiKey: env.NOVELCHAT_AI_KEY ?? '',
    model: env.NOVELCHAT_AI_MODEL || DEFAULT_AI.model,
  }
  if (ai.apiKey.trim() === '') fail('.env.local 里没有 NOVELCHAT_AI_KEY（格式见 .env.example）')

  const picked = pickChapters(prepareImport(new Uint8Array(readFileSync(file))).chapters, chapterArg)
  const narrator: CharacterRef = { id: 'narrator', name: '小助手', aliases: [], isNarrator: true }
  const characters: CharacterRef[] = [narrator]
  let nextId = 1
  const newId = () => `p${nextId++}`
  let totalTokens = 0
  const outDir = join('tests', 'private', 'out')
  mkdirSync(outDir, { recursive: true })

  for (const chapter of picked) {
    const units = splitUnits(chapter.text)
    let tokens = 0
    const lines: string[] = [`# ${chapter.title}`, '']
    const raws: RawReply[] = []
    const batches = splitBatches(units)

    for (const [b, spec] of batches.entries()) {
      const batchUnits = unitsOfBatch(units, spec)
      // 插图不交给 AI（和 App 里一样，计划 12）
      const { text: output, images } = splitImageUnits(batchUnits.output)
      const context = splitImageUnits(batchUnits.context).text
      let messages: MessageDraft[] = []
      if (lengthOf(output) > MAX_AI_BATCH_CHARS) {
        lines.push(`> 第 ${b + 1} 批超过 ${MAX_AI_BATCH_CHARS} 字，不问 AI`, '')
        messages = buildRawFallback(output, narrator.id)
      } else if (output.length > 0) {
        let asked = 0
        const ask: Ask = async (askContext, askUnits, found, problem) => {
          const where = `第 ${b + 1} 批第 ${++asked} 次（小块 ${askUnits[0]!.id}–${askUnits[askUnits.length - 1]!.id}）`
          const cast = [narrator, ...mergeCharacters(found, characters, newId).people]
          const reply = await callChat(
            ai,
            [
              { role: 'system', content: SYSTEM_PROMPT },
              { role: 'user', content: buildUserPrompt(cast, askContext, askUnits, problem) },
            ],
            fetchTransport,
          )
          if (!reply.ok) {
            lines.push(`> ${where}请求失败：${reply.error.kind} ${reply.error.message ?? ''}`, '')
            if (reply.error.kind === 'truncated') return { type: 'truncated' }
            return reply.error.kind === 'rejected' ? { type: 'refused' } : { type: 'stopped', error: reply.error }
          }
          tokens += reply.tokens
          const raw: RawReply = { batch: b, attempt: asked, content: reply.content, tokens: reply.tokens }
          raws.push(raw)
          const r = readReply(reply.content, askUnits, cast)
          if (r.ok && r.reason !== undefined) lines.push(`> ${where}修好了：${r.reason}；按原文补的小块：${r.fixed.join('、') || '没有'}`, '')
          if (!r.ok) lines.push(`> ${where}用不了：${r.reason}`, '')
          if (!r.ok || r.reason !== undefined) raw.rejected = r.reason
          return { type: 'reply', content: reply.content, characters: cast }
        }
        const recognized = await recognize(ask, output, context)
        if (recognized.type === 'stopped') fail(`第 ${b + 1} 批停下了：${recognized.error.kind} ${recognized.error.message ?? ''}`)
        if (recognized.type === 'ok') {
          if (recognized.raw) lines.push(`> 第 ${b + 1} 批按原文发`, '')
          const merged = mergeResult(output, recognized.result, characters, newId)
          characters.push(...merged.newCharacters)
          for (const u of merged.characterUpdates) Object.assign(characters.find((c) => c.id === u.id)!, { name: u.name, aliases: u.aliases })
          messages = merged.messages
        }
      }
      messages = insertImages(messages, images, narrator.id)
      const nameOf = (id: string | null) => (id === null ? '某人' : (characters.find((c) => c.id === id)?.name ?? '？'))
      for (const m of messages) {
        const text =
          m.kind === 'image' ? `[第 ${m.imageNo} 张图]` : m.kind === 'action' ? `（${m.text}）` : m.action ? `${m.text}（${m.action}）` : m.text
        lines.push(`**${nameOf(m.speakerId)}**：${text.replace(/\n/g, ' / ')}`, '')
      }
      console.log(`${chapter.title}：第 ${b + 1}/${batches.length} 批好了`)
    }

    const people = characters.filter((c) => !c.isNarrator).map((c) => (c.aliases.length ? `${c.name}（${c.aliases.join('、')}）` : c.name))
    lines.push('---', '', `到这一章为止的人物：${people.join('，') || '（没有）'}`, '', `这一章用量：${tokens} token`)
    const stem = join(outDir, `${basename(file).replace(/\.txt$/i, '')}-${chapter.index}`)
    writeFileSync(`${stem}.md`, lines.join('\n'))
    writeFileSync(`${stem}.raw.json`, JSON.stringify(raws, null, 2))
    totalTokens += tokens
    console.log(`写好了：${stem}.md（${tokens} token）`)
  }
  if (picked.length > 1) console.log(`一共 ${totalTokens} token`)
}

main().catch((e: unknown) => fail(String(e)))
