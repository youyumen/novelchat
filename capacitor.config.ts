import type { CapacitorConfig } from '@capacitor/cli'

/**
 * 安卓打包（计划 5）：桌面名字"工作台"，包名里没有"微信""小说"（需求 PLAT-04）。
 * 状态栏：边到边，浅底深色图标；网页自己用 env(safe-area-inset-*) 留边（theme.css）。
 * AI 请求直接调 CapacitorHttp.request（platform/http.ts），不让它接管 fetch。
 */
const config: CapacitorConfig = {
  appId: 'com.youyumen.workbench',
  appName: '工作台',
  webDir: 'dist',
  plugins: {
    SystemBars: {
      insetsHandling: 'native',
      initialViewportFitValueHint: 'cover',
      style: 'LIGHT',
    },
  },
}

export default config
