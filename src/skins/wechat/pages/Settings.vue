<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useUpdateStore } from '../../../stores/update'
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'

/**
 * 设置：照安卓微信 8.0.67 以后的新样子（上面一个搜索框，按"账号""通用""功能""帮助与关于"分组）。
 * 能点的："通用"里的"更多"（AI 接口页）、"功能"里的"聊天记录管理"（备份与恢复，计划 10）、"关于工作台"（版本更新在里面）。
 * "关于工作台"后面是工作台自己的真实版本号，不冒充微信的版本。
 */
const router = useRouter()
const update = useUpdateStore()

const SECTIONS: { title: string; rows: { title: string; value?: string }[] }[] = [
  { title: '账号', rows: [{ title: '个人资料' }, { title: '账号安全' }, { title: '个人信息与权限' }] },
  { title: '通用', rows: [{ title: '通知' }, { title: '界面与显示' }, { title: '朋友权限' }, { title: '存储空间' }, { title: '更多' }] },
  {
    title: '功能',
    rows: [{ title: '聊天' }, { title: '音视频通话' }, { title: '聊天记录管理' }, { title: '其他功能' }, { title: '插件', value: '可启用微信输入法' }],
  },
  { title: '帮助与关于', rows: [{ title: '帮助与反馈' }, { title: '关于工作台', value: `版本 ${update.current}` }] },
]

function open(section: string, row: string): void {
  if (section === '通用' && row === '更多') void router.push('/settings/general')
  if (section === '功能' && row === '聊天记录管理') void router.push('/settings/chat-history')
  if (section === '帮助与关于' && row === '关于工作台') void router.push('/settings/about')
}
</script>

<template>
  <div class="page">
    <NavBar title="设置" back />
    <div class="scroll">
      <div class="search"><Icon name="search" :size="16" /><span>搜索</span></div>
      <template v-for="s in SECTIONS" :key="s.title">
        <div class="section">{{ s.title }}</div>
        <CellGroup class="group">
          <Cell v-for="r in s.rows" :key="r.title" :title="r.title" :value="r.value" arrow strong @click="open(s.title, r.title)" />
        </CellGroup>
      </template>
      <CellGroup class="gap"><Cell title="切换账号" center /></CellGroup>
      <CellGroup class="gap"><Cell title="退出登录" center /></CellGroup>
      <div class="links"><span>个人信息收集清单</span><i /><span>第三方信息共享清单</span></div>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.search {
  height: 36px;
  margin: 0 8px 4px;
  border-radius: 6px;
  background: var(--wx-cell-bg);
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  font-size: 16px;
  color: var(--wx-text-3);
}
.section {
  padding: 14px 16px 6px;
  font-size: 13px;
  color: var(--wx-text-2);
}
.group {
  margin-bottom: 0;
}
.gap {
  margin-top: 8px;
}
.links {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  padding: 32px 16px 40px;
  font-size: 13px;
  color: var(--wx-link);
}
.links i {
  width: 0.5px;
  height: 12px;
  background: var(--wx-text-3);
}
</style>
