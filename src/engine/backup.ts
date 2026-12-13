import { existingKeys, readAllForBackup, writeRestore } from '../db/backup'
import { backupFileName, isEmptyBackup, makeBackup, packBackup, planRestore, unpackBackup, type RestorePlan } from '../db/backupFile'
import type { NovelDb } from '../db/schema'
import { isQuotaError } from './books'

/** 打包好的备份：文件名和 zip 的内容（计划 12 起带插图） */
export interface BackupOutput {
  fileName: string
  data: Uint8Array
}

/** 打包备份（计划 10）。七张表都是空的（没有群聊、朋友、私聊、账单）返回 null */
export async function exportBackup(db: NovelDb, now: number, appVersion: string): Promise<BackupOutput | null> {
  const tables = await readAllForBackup(db)
  const file = makeBackup(tables, appVersion, now)
  if (isEmptyBackup(file)) return null
  const images = await Promise.all(
    tables.images.map(async (i) => ({ bookId: i.bookId, no: i.no, data: new Uint8Array(await i.data.arrayBuffer()) })),
  )
  const avatars = await Promise.all(
    tables.avatars.flatMap((a) =>
      ([[a.image, false], [a.prev, true]] as const).flatMap(([blob, prev]) =>
        blob ? [blob.arrayBuffer().then((buf) => ({ id: a.id, prev, data: new Uint8Array(buf) }))] : [],
      ),
    ),
  )
  return { fileName: backupFileName(now), data: packBackup(file, images, avatars) }
}

/** 读备份文件的结果：能恢复就给出要补的行；不能就说原因（nothing = 手机上什么都不缺） */
export type RestoreCheck = { ok: true; plan: RestorePlan } | { ok: false; reason: 'not-backup' | 'too-new' | 'nothing' }

/** 读备份文件（zip，或者 1.0.7 的 .json）、和手机上的比一遍，算出要补哪些行（还不写） */
export async function prepareRestore(db: NovelDb, bytes: Uint8Array): Promise<RestoreCheck> {
  const unpacked = unpackBackup(bytes)
  if (typeof unpacked === 'string') return { ok: false, reason: unpacked }
  const plan = planRestore(unpacked.file, await existingKeys(db), unpacked.images)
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
