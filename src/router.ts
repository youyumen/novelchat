import { createRouter, createWebHashHistory } from 'vue-router'
import Chat from './skins/wechat/pages/Chat.vue'
import ChatList from './skins/wechat/pages/ChatList.vue'
import Contacts from './skins/wechat/pages/Contacts.vue'
import Discover from './skins/wechat/pages/Discover.vue'
import Me from './skins/wechat/pages/Me.vue'
import RenameGroup from './skins/wechat/pages/RenameGroup.vue'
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
    { path: '/rename', component: RenameGroup },
    { path: '/settings', component: Settings },
    { path: '/settings/general', component: SettingsGeneral },
  ],
})
