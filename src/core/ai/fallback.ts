import type { MessageDraft, Unit } from '../model'
import { splitLongNarration } from '../parse/longNarration'
import { groupByPara, renderUnit } from '../parse/units'

/** AI 的结果一直没通过检查时，这一批按段落原样发成旁白（需求 AI-05） */
export function buildRawFallback(units: Unit[], narratorId: string): MessageDraft[] {
  const messages: MessageDraft[] = []
  for (const para of groupByPara(units)) {
    const unitIds = para.map((u) => u.id)
    const text = para.map((u) => renderUnit(u, true)).join('')
    for (const piece of splitLongNarration(text)) {
      messages.push({ unitIds: [...unitIds], kind: 'narration', text: piece, speakerId: narratorId })
    }
  }
  return messages
}
