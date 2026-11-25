import type { CharacterRef, Unit } from '../model'
import { mergeResult, type MergeOutput } from './merge'
import { parseAiResult } from './protocol'
import { validateResult } from './validate'

export type InterpretResult = { ok: true; output: MergeOutput } | { ok: false; reason: string }

/**
 * 处理 AI 对一批小块的返回：解析 → 检查 → 合并。
 * units：这一批要输出的小块（不含参考块）；characters：本书已有的人物（含旁白）。
 */
export function interpretReply(raw: string, units: Unit[], characters: CharacterRef[], newId: () => string): InterpretResult {
  const parsed = parseAiResult(raw)
  if (!parsed.ok) return parsed
  const knownNames = characters.filter((c) => !c.isNarrator).flatMap((c) => [c.name, ...c.aliases])
  const checked = validateResult(units, parsed.value, knownNames)
  if (!checked.ok) return checked
  return { ok: true, output: mergeResult(units, parsed.value, characters, newId) }
}
