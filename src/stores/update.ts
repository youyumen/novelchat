import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { readReleases, type UpdateCheck } from '../core/update'
import { canSelfUpdate, installer, type Installer } from '../platform/apkInstaller'
import { APP_VERSION } from '../platform/appVersion'
import { fetchReleases } from '../platform/github'

export interface UpdateDeps {
  /** 现在装的版本号 */
  current: string
  /** 在安卓 App 里（浏览器里不能下载安装） */
  native: boolean
  fetchReleases: () => Promise<unknown>
  installer: Installer
}

/** idle 还没查过；checking 正在查；ready 查到了；downloading 正在下；downloaded 下好了，可以装 */
export type UpdatePhase = 'idle' | 'checking' | 'ready' | 'downloading' | 'downloaded'

/**
 * 版本更新（计划 6）：查 GitHub 上有没有新版本、下载、交给系统安装。
 * 方法直接返回结果，由页面决定提示什么（"关于微信"页悄悄查，查不到不提示）。
 */
export function makeUpdate(deps: UpdateDeps) {
  const phase = shallowRef<UpdatePhase>('idle')
  const result = shallowRef<UpdateCheck | null>(null)
  /** 最近一次查失败了（页面上按钮变"重试"） */
  const checkFailed = shallowRef(false)
  const progress = shallowRef({ received: 0, total: 0 })
  const apkPath = shallowRef<string | null>(null)
  /** 下好的那个 apk 是哪个版本 */
  let downloadedVersion: string | null = null

  const hasNew = computed(() => result.value?.newer === true)
  const percent = computed(() => {
    const { received, total } = progress.value
    return total > 0 ? Math.min(100, Math.floor((received / total) * 100)) : 0
  })

  /** 查一次。正在查、正在下的时候不动（返回 busy） */
  async function check(): Promise<'ok' | 'failed' | 'busy'> {
    if (phase.value === 'checking' || phase.value === 'downloading') return 'busy'
    const before = phase.value
    phase.value = 'checking'
    try {
      const next = readReleases(await deps.fetchReleases(), deps.current)
      if (!next) throw new Error('GitHub 返回的数据不对')
      result.value = next
      checkFailed.value = false
      const sameAsDownloaded = apkPath.value !== null && next.newer && next.latest?.version === downloadedVersion
      phase.value = sameAsDownloaded ? 'downloaded' : 'ready'
      return 'ok'
    } catch {
      checkFailed.value = true
      phase.value = before
      return 'failed'
    }
  }

  /** 下载查到的新版本。不在安卓上、没有新版本、正在下：skipped */
  async function download(): Promise<'done' | 'failed' | 'skipped'> {
    const latest = result.value?.latest
    if (!deps.native || !latest || !result.value?.newer || phase.value === 'downloading' || phase.value === 'checking') return 'skipped'
    phase.value = 'downloading'
    progress.value = { received: 0, total: latest.apkSize }
    apkPath.value = null
    try {
      const path = await deps.installer.download({ url: latest.apkUrl, size: latest.apkSize, sha256: latest.sha256 }, (received, total) => {
        progress.value = { received, total }
      })
      apkPath.value = path
      downloadedVersion = latest.version
      phase.value = 'downloaded'
      return 'done'
    } catch {
      phase.value = 'ready'
      return 'failed'
    }
  }

  /** 交给系统安装；系统不允许这个 App 装应用时返回 need-permission（先去设置里打开） */
  async function install(): Promise<'started' | 'need-permission' | 'failed'> {
    const path = apkPath.value
    if (phase.value !== 'downloaded' || !path) return 'failed'
    try {
      if (!(await deps.installer.canInstall())) return 'need-permission'
      await deps.installer.install(path)
      return 'started'
    } catch {
      return 'failed'
    }
  }

  const openInstallSettings = (): Promise<void> => deps.installer.openInstallSettings()

  return {
    current: deps.current,
    native: deps.native,
    phase,
    result,
    checkFailed,
    progress,
    percent,
    apkPath,
    hasNew,
    check,
    download,
    install,
    openInstallSettings,
  }
}

export const useUpdateStore = defineStore('update', () =>
  makeUpdate({ current: APP_VERSION, native: canSelfUpdate, fetchReleases, installer }),
)
