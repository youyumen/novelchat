<script setup lang="ts">
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { MY_WXID } from '../me'

/** 添加朋友（计划 8）：照真微信列出每一行，只有搜索框能用 */
const router = useRouter()

const ROWS = [
  { title: '扫一扫', sub: '扫描二维码名片', icon: 'af-scan', color: 'var(--wx-blue)' },
  { title: '手机联系人', sub: '添加通讯录中的朋友', icon: 'af-phone', color: 'var(--wx-green)' },
  { title: '雷达', sub: '添加身边的朋友', icon: 'af-radar', color: 'var(--wx-purple)' },
  { title: '企业微信联系人', sub: '通过手机号搜索企业微信用户', icon: 'af-work', color: 'var(--wx-blue)' },
  { title: '面对面建群', sub: '与身边的朋友进入同一个群聊', icon: 'af-face', color: 'var(--wx-green)' },
  { title: '公众号', sub: '获取更多资讯和服务', icon: 'af-official', color: 'var(--wx-blue)' },
]
</script>

<template>
  <div class="page">
    <NavBar class="nav-white" title="添加朋友" back />
    <div class="search" @click="router.push('/add-friend/search')">
      <Icon name="search" :size="16" />
      <span>搜索 账号/手机号</span>
    </div>
    <div class="list">
      <div v-for="r in ROWS" :key="r.title" class="row">
        <span class="icon" :style="{ color: r.color }"><Icon :name="r.icon" :size="26" /></span>
        <div class="body">
          <div class="text">
            <div class="title">{{ r.title }}</div>
            <div class="sub">{{ r.sub }}</div>
          </div>
          <Icon class="arrow" name="chevron-right" :size="16" />
        </div>
      </div>
    </div>
    <div class="mine">
      <span>我的微信号：{{ MY_WXID }}</span>
      <Icon name="qrcode" :size="16" />
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--wx-cell-bg);
}
.nav-white {
  background: var(--wx-cell-bg);
}
.search {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  margin: 4px 12px 8px;
  border-radius: 6px;
  background: #f2f2f2;
  font-size: 16px;
  color: var(--wx-text-3);
}
.row {
  display: flex;
  align-items: center;
  height: 64px;
  padding-left: 16px;
}
.icon {
  flex: none;
  display: flex;
  margin-right: 16px;
}
.body {
  flex: 1;
  min-width: 0;
  height: 100%;
  display: flex;
  align-items: center;
  padding-right: 16px;
  border-bottom: 0.5px solid var(--wx-line);
}
.row:last-child .body {
  border-bottom: 0;
}
.text {
  flex: 1;
  min-width: 0;
}
.title {
  font-size: 17px;
  font-weight: 500;
}
.sub {
  margin-top: 2px;
  font-size: 12px;
  color: var(--wx-text-3);
}
.arrow {
  color: var(--wx-text-3);
}
.mine {
  margin-top: auto;
  padding: 16px 0 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font-size: 14px;
  color: var(--wx-text-2);
}
</style>
