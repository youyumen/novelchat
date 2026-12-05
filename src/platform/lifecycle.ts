import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

/**
 * App 切到前台、后台时调 cb(是不是在前台)，先按现在的状态调一次。
 * 安卓上用 Capacitor 的 pause / resume（WebView 不一定发 visibilitychange）；浏览器里用 visibilitychange。
 */
export function onForegroundChange(cb: (foreground: boolean) => void): void {
  if (Capacitor.isNativePlatform()) {
    void App.addListener('pause', () => cb(false))
    void App.addListener('resume', () => cb(true))
    cb(true)
    return
  }
  const check = () => cb(document.visibilityState === 'visible')
  document.addEventListener('visibilitychange', check)
  check()
}
