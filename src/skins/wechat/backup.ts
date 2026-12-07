/** 备份与恢复页的文字（计划 10）：不能恢复的原因、恢复确认框 */

export type RestoreRefusal = 'not-backup' | 'too-new' | 'nothing'

/** 不能恢复时提示框里的话 */
export const REFUSAL_TEXT: Record<RestoreRefusal, string> = {
  'not-backup': '这不是工作台的备份文件',
  'too-new': '这个备份是新版本的工作台做的，先更新再恢复',
  nothing: '备份里的内容手机上都有了',
}

/** 恢复确认框的大字和小字：有手机上没有的群聊就说几个；没有就说只补朋友、私聊和账单 */
export function restoreSheetText(newBooks: number): { title: string; sub: string } {
  if (newBooks > 0) return { title: `恢复备份里的 ${newBooks} 个群聊？`, sub: '手机上已经有的群聊不会改动' }
  return { title: '备份里的群聊手机上都有了', sub: '只补上手机上没有的朋友、私聊和账单' }
}

/** 出错时提示框里的原因 */
export const errorReason = (e: unknown): string => (e instanceof Error && e.message ? e.message : String(e))
