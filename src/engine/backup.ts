import { existingKeys, readAllForBackup, writeRestore } from '../db/backup'
import { backupFileName, isEmptyBackup, makeBackup, parseBackup, planRestore, type RestorePlan } from '../db/backupFile'
import type { NovelDb } from '../db/schema'
import { isQuotaError } from './books'

/** 打包好的备份：文件名和内容 */
export interface BackupOutput {
  fileName: string
  text: string
}

/** 打包备份（计划 10）。七张表都是空的（没有群聊、朋友、私聊、账单）返回 null */
export async function exportBackup(db: NovelDb, now: number, appVersion: string): Promise<BackupOutput | null> {
  const file = makeBackup(await readAllForBackup(db), appVersion, now)
  if (isEmptyBackup(file)) return null
  return { fileName: backupFileName(now), text: JSON.stringify(file) }
}

/** 读备份文件的结果：能恢复就给出要补的行；不能就说原因（nothing = 手机上什么都不缺） */
export type RestoreCheck = { ok: true; plan: RestorePlan } | { ok: false; reason: 'not-backup' | 'too-new' | 'nothing' }

/** 读备份文件、和手机上的比一遍，算出要补哪些行（还不写） */
export async function prepareRestore(db: NovelDb, text: string): Promise<RestoreCheck> {
  const file = parseBackup(text)
  if (typeof file === 'string') return { ok: false, reason: file }
  const plan = planRestore(file, await existingKeys(db))
  if (plan.newBooks === 0 && !plan.hasOthers) return { ok: false, reason: 'nothing' }
  return { ok: true, plan }
}

/** 写进去：要么全写进去，要么一条都不写。空间不够时说清楚 */
export async function applyRestore(db: NovelDb, plan: RestorePlan): Promise<void> {
  try {
    await writeRestore(db, plan)
  } catch (e) {
    if (isQuotaError(e)) throw new Error('手机存储空间不够')
    throw e
  }
}
