import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { startEngine } from './engine/app'
import { minimizeApp, onBackButton } from './platform/backButton'
import { router } from './router'
import { handleBack } from './skins/wechat/back'
import './skins/wechat/theme.css'

createApp(App).use(createPinia()).use(router).mount('#app')
void startEngine()

// 安卓返回键：逐级返回，在首页回到桌面（需求 PLAT-05）
onBackButton(() =>
  handleBack({
    path: router.currentRoute.value.path,
    hasHistory: Boolean(history.state?.back),
    back: () => router.back(),
    home: () => void router.replace('/chats'),
    minimize: minimizeApp,
  }),
)
