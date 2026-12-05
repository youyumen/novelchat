import { createRouter, createWebHashHistory } from 'vue-router'
import About from './skins/wechat/pages/About.vue'
import AppUpdate from './skins/wechat/pages/AppUpdate.vue'
import ChapterList from './skins/wechat/pages/ChapterList.vue'
import Chat from './skins/wechat/pages/Chat.vue'
import ChatFiles from './skins/wechat/pages/ChatFiles.vue'
import ChatInfo from './skins/wechat/pages/ChatInfo.vue'
import ChatList from './skins/wechat/pages/ChatList.vue'
import Contacts from './skins/wechat/pages/Contacts.vue'
import Discover from './skins/wechat/pages/Discover.vue'
import Me from './skins/wechat/pages/Me.vue'
import RenameGroup from './skins/wechat/pages/RenameGroup.vue'
import SearchHistory from './skins/wechat/pages/SearchHistory.vue'
import Settings from './skins/wechat/pages/Settings.vue'
import SettingsGeneral from './skins/wechat/pages/SettingsGeneral.vue'
import TabLayout from './skins/wechat/pages/TabLayout.vue'

export const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', redirect: '/chats' },
    {
      path: '/',
      component: TabLayout,
      children: [
        { path: 'chats', component: ChatList },
        { path: 'contacts', component: Contacts },
        { path: 'discover', component: Discover },
        { path: 'me', component: Me },
      ],
    },
    { path: '/chat/:bookId', component: Chat },
    // 群里往下点：聊天信息 → 查找聊天记录 → 文件 → 章节列表（ChapterList 跳章以后退 4 步回群里）
    { path: '/chat/:bookId/info', component: ChatInfo },
    { path: '/chat/:bookId/search', component: SearchHistory },
    { path: '/chat/:bookId/files', component: ChatFiles },
    { path: '/chat/:bookId/chapters', component: ChapterList },
    { path: '/rename', component: RenameGroup },
    { path: '/settings', component: Settings },
    { path: '/settings/general', component: SettingsGeneral },
    // 设置 → 关于微信 → 版本更新（计划 6）
    { path: '/settings/about', component: About },
    { path: '/settings/about/update', component: AppUpdate },
  ],
})
