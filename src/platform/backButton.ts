import { App } from '@capacitor/app'
import { Capacitor } from '@capacitor/core'

/** 安卓返回键和返回手势：登记了就没有默认行为（不会直接退出 App），全由 handler 决定。浏览器里什么都不做 */
export function onBackButton(handler: () => void): void {
  if (!Capacitor.isNativePlatform()) return
  void App.addListener('backButton', () => handler())
}

/** 回到桌面，App 留在后台（浏览器里什么都不做） */
export function minimizeApp(): void {
  if (Capacitor.isNativePlatform()) void App.minimizeApp()
}
