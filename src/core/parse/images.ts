import { OBJECT_MARK } from '../import/decode'
import type { MessageDraft, Unit } from '../model'

/** 插图的小块：原文里单独一行"U+FFFC 加第几张图"（计划 12，设计文档 4.2） */
const IMAGE_LINE = new RegExp(`^${OBJECT_MARK}(\\d+)$`)

/** 这个小块是插图就返回第几张图，不是返回 null */
export function imageNoOf(unit: Pick<Unit, 'text' | 'quoted'>): number | null {
  if (unit.quoted) return null
  const m = IMAGE_LINE.exec(unit.text)
  return m ? Number(m[1]) : null
}

/** 分开文字小块和插图小块（插图不交给 AI） */
export function splitImageUnits(units: Unit[]): { text: Unit[]; images: Unit[] } {
  const text: Unit[] = []
  const images: Unit[] = []
  for (const u of units) (imageNoOf(u) === null ? text : images).push(u)
  return { text, images }
}

/**
 * 把插图按原文位置插进一批消息里：插在小块编号比它小的最后一条消息后面，没有就放最前面；
 * 每张图一条小助手的消息
 */
export function insertImages(messages: MessageDraft[], images: Unit[], narratorId: string): MessageDraft[] {
  if (images.length === 0) return messages
  const firstId = messages.map((m) => (m.unitIds.length > 0 ? Math.min(...m.unitIds) : Infinity))
  /** 第 i 条消息后面要放的图；-1 是最前面 */
  const after = new Map<number, MessageDraft[]>()
  for (const unit of [...images].sort((a, b) => a.id - b.id)) {
    let at = -1
    firstId.forEach((id, i) => {
      if (id < unit.id) at = i
    })
    const draft: MessageDraft = { unitIds: [unit.id], kind: 'image', text: '', speakerId: narratorId, imageNo: imageNoOf(unit)! }
    after.set(at, [...(after.get(at) ?? []), draft])
  }
  const out: MessageDraft[] = [...(after.get(-1) ?? [])]
  messages.forEach((m, i) => out.push(m, ...(after.get(i) ?? [])))
  return out
}
