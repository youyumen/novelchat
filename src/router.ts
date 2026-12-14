import { createRouter, createWebHashHistory } from 'vue-router'
import About from './skins/wechat/pages/About.vue'
import AddBankCard from './skins/wechat/pages/AddBankCard.vue'
import AddFriend from './skins/wechat/pages/AddFriend.vue'
import AddFriendSearch from './skins/wechat/pages/AddFriendSearch.vue'
import AppUpdate from './skins/wechat/pages/AppUpdate.vue'
import AvatarCrop from './skins/wechat/pages/AvatarCrop.vue'
import AvatarView from './skins/wechat/pages/AvatarView.vue'
import Backup from './skins/wechat/pages/Backup.vue'
import BankCards from './skins/wechat/pages/BankCards.vue'
import Bill from './skins/wechat/pages/Bill.vue'
import CardAdded from './skins/wechat/pages/CardAdded.vue'
import CardDetail from './skins/wechat/pages/CardDetail.vue'
import ChapterList from './skins/wechat/pages/ChapterList.vue'
import Chat from './skins/wechat/pages/Chat.vue'
import ChatFiles from './skins/wechat/pages/ChatFiles.vue'
import ChatHistory from './skins/wechat/pages/ChatHistory.vue'
import ChatInfo from './skins/wechat/pages/ChatInfo.vue'
import ChatList from './skins/wechat/pages/ChatList.vue'
import ContactProfile from './skins/wechat/pages/ContactProfile.vue'
import Contacts from './skins/wechat/pages/Contacts.vue'
import ContactSettings from './skins/wechat/pages/ContactSettings.vue'
import Discover from './skins/wechat/pages/Discover.vue'
import EditCard from './skins/wechat/pages/EditCard.vue'
import Me from './skins/wechat/pages/Me.vue'
import MemberMessages from './skins/wechat/pages/MemberMessages.vue'
import MemberProfile from './skins/wechat/pages/MemberProfile.vue'
import MemberSearch from './skins/wechat/pages/MemberSearch.vue'
import MyProfile from './skins/wechat/pages/MyProfile.vue'
import PrivateChat from './skins/wechat/pages/PrivateChat.vue'
import RenameGroup from './skins/wechat/pages/RenameGroup.vue'
import SearchHistory from './skins/wechat/pages/SearchHistory.vue'
import Service from './skins/wechat/pages/Service.vue'
import Settings from './skins/wechat/pages/Settings.vue'
import SettingsGeneral from './skins/wechat/pages/SettingsGeneral.vue'
import TabLayout from './skins/wechat/pages/TabLayout.vue'
import Wallet from './skins/wechat/pages/Wallet.vue'
import WalletBalance from './skins/wechat/pages/WalletBalance.vue'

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
    // 查找聊天记录 → 群成员 → 一个人的消息；点一条进群聊（/chat/:bookId?msg=消息 id），返回回到这里
    { path: '/chat/:bookId/search/members', component: MemberSearch },
    { path: '/chat/:bookId/search/members/:who', component: MemberMessages },
    { path: '/chat/:bookId/files', component: ChatFiles },
    { path: '/chat/:bookId/chapters', component: ChapterList },
    // 单击头像 / 聊天信息点成员 → 人物资料 → 点头像看大图，··· 里换头像 → 裁剪
    { path: '/chat/:bookId/member/:charId', component: MemberProfile },
    { path: '/chat/:bookId/member/:charId/avatar', component: AvatarView },
    { path: '/me/profile', component: MyProfile },
    { path: '/me/avatar', component: AvatarView },
    { path: '/avatar/crop', component: AvatarCrop },
    { path: '/rename', component: RenameGroup },
    // 聊天信息 → 群聊名称：改已有的群（计划 8）
    { path: '/chat/:bookId/rename', component: RenameGroup },
    // ⊕ / 通讯录 → 添加朋友 → 搜索 → 资料 → 朋友设置；私聊（朋友和微信团队，计划 8）
    { path: '/add-friend', component: AddFriend },
    { path: '/add-friend/search', component: AddFriendSearch },
    { path: '/contact/:id', component: ContactProfile },
    { path: '/contact/:id/settings', component: ContactSettings },
    { path: '/dm/:id', component: PrivateChat },
    { path: '/settings', component: Settings },
    { path: '/settings/general', component: SettingsGeneral },
    // 设置 → 聊天记录管理 → 备份与恢复（计划 10）
    { path: '/settings/chat-history', component: ChatHistory },
    { path: '/settings/chat-history/backup', component: Backup },
    // 设置 → 关于工作台 → 版本更新（计划 6）
    { path: '/settings/about', component: About },
    { path: '/settings/about/update', component: AppUpdate },
    // 我 → 服务 → 钱包：零钱是 AI 余额，银行卡里填 Key，账单是 AI 用量（计划 7）
    { path: '/service', component: Service },
    { path: '/wallet', component: Wallet },
    { path: '/wallet/balance', component: WalletBalance },
    { path: '/wallet/cards', component: BankCards },
    { path: '/wallet/cards/add', component: AddBankCard },
    // 添加成功：换掉添加页（返回直接回银行卡）
    { path: '/wallet/cards/added', component: CardAdded },
    // 点一张卡：卡片详情；点卡号 / 地址 / 模型进修改页（计划 9）
    { path: '/wallet/cards/:id', component: CardDetail },
    { path: '/wallet/cards/:id/edit/:field', component: EditCard },
    { path: '/wallet/bill', component: Bill },
  ],
})
