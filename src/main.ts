import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { startEngine } from './engine/app'
import { router } from './router'
import './skins/wechat/theme.css'

createApp(App).use(createPinia()).use(router).mount('#app')
void startEngine()
