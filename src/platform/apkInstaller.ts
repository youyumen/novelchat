import { Capacitor, registerPlugin, type PluginListenerHandle } from '@capacitor/core'

/** 下载新 apk、交给系统安装（安卓上是 App 里自己的插件 ApkInstaller，见 ApkInstallerPlugin.java） */
export interface Installer {
  /** 下到手机上，返回文件路径；onProgress(已下字节, 总字节)。大小或 sha256 对不上算失败 */
  download(apk: { url: string; size: number; sha256: string | null }, onProgress: (received: number, total: number) => void): Promise<string>
  /** 系统允不允许这个 App 安装应用 */
  canInstall(): Promise<boolean>
  /** 打开系统里"允许安装应用"的设置页 */
  openInstallSettings(): Promise<void>
  /** 弹出系统的安装确认 */
  install(path: string): Promise<void>
}

/** 在安卓 App 里才能自己下载安装；浏览器里不行 */
export const canSelfUpdate = Capacitor.isNativePlatform()

interface ApkInstallerPlugin {
  download(options: { url: string; size: number; sha256: string | null }): Promise<{ path: string }>
  canInstall(): Promise<{ value: boolean }>
  openInstallSettings(): Promise<void>
  install(options: { path: string }): Promise<void>
  addListener(event: 'progress', listener: (p: { received: number; total: number }) => void): Promise<PluginListenerHandle>
}

const plugin = registerPlugin<ApkInstallerPlugin>('ApkInstaller')

export const installer: Installer = {
  async download(apk, onProgress) {
    const handle = await plugin.addListener('progress', (p) => onProgress(p.received, p.total))
    try {
      return (await plugin.download(apk)).path
    } finally {
      void handle.remove()
    }
  },
  async canInstall() {
    return (await plugin.canInstall()).value
  },
  async openInstallSettings() {
    await plugin.openInstallSettings()
  },
  async install(path) {
    await plugin.install({ path })
  },
}
