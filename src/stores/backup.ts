import { defineStore } from 'pinia'
import type { RestorePlan } from '../db/backupFile'
import type { NovelDb } from '../db/schema'
import { db as appDb } from '../engine/app'
import { applyRestore, exportBackup, prepareRestore, type RestoreCheck } from '../engine/backup'
import { APP_VERSION } from '../platform/appVersion'
import { shareFile } from '../platform/shareFile'
import { useAvatarsStore } from './avatars'
import { useFriendsStore } from './friends'
import { useLibraryStore } from './library'
import { useWalletStore } from './wallet'

export interface BackupDeps {
  db: NovelDb
  /** 存成文件、弹分享面板（App 里是 platform/shareFile） */
  share: (name: string, data: Uint8Array) => Promise<void>
  appVersion: string
  now?: () => number
  /** 恢复好以后刷新聊天列表、朋友、账单 */
  afterRestore?: () => Promise<void>
}

/** 备份与恢复（计划 10） */
export function makeBackupStore(deps: BackupDeps) {
  const now = deps.now ?? Date.now

  /** 打包、弹分享面板；什么都没有时不打包，返回 'empty' */
  async function backup(): Promise<'empty' | 'shared'> {
    const out = await exportBackup(deps.db, now(), deps.appVersion)
    if (!out) return 'empty'
    await deps.share(out.fileName, out.data)
    return 'shared'
  }

  /** 读选好的文件，算出要补哪些行（还不写） */
  async function check(file: { arrayBuffer(): Promise<ArrayBuffer> }): Promise<RestoreCheck> {
    return prepareRestore(deps.db, new Uint8Array(await file.arrayBuffer()))
  }

  /** 写进去，再刷新用到这些数据的页面 */
  async function restore(plan: RestorePlan): Promise<void> {
    await applyRestore(deps.db, plan)
    await deps.afterRestore?.()
  }

  return { backup, check, restore }
}

export const useBackupStore = defineStore('backup', () =>
  makeBackupStore({
    db: appDb,
    share: shareFile,
    appVersion: APP_VERSION,
    afterRestore: async () => {
      await useLibraryStore().refresh()
      await useFriendsStore().refresh()
      await useAvatarsStore().refresh()
      await useWalletStore().loadBill()
    },
  }),
)
