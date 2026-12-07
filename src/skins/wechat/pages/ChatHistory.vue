<script setup lang="ts">
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'

/**
 * 设置 → 功能 → 聊天记录管理（计划 10）：照安卓微信 2026 年的样子（灰底上两张白色圆角卡片，底部一行蓝字）。
 * 能点的只有"备份与恢复"；"导入与导出"、"清空全部聊天记录"点了没反应。
 */
const router = useRouter()

const CARDS = [
  { key: 'transfer', icon: 'chat-transfer', title: '导入与导出', desc: '从其它设备导入聊天记录，或将聊天记录导出到其它设备。' },
  { key: 'backup', icon: 'backup-clock', title: '备份与恢复', desc: '把手机里的聊天记录备份到其他存储设备，以便在遗失或使用新手机时恢复聊天记录。' },
] as const

function open(key: string): void {
  if (key === 'backup') void router.push('/settings/chat-history/backup')
}
</script>

<template>
  <div class="page">
    <NavBar title="聊天记录管理" back />
    <div class="scroll">
      <div v-for="c in CARDS" :key="c.key" class="card" @click="open(c.key)">
        <div class="text">
          <div class="title"><Icon :name="c.icon" :size="20" /><span>{{ c.title }}</span></div>
          <div class="desc">{{ c.desc }}</div>
        </div>
        <Icon class="arrow" name="chevron-right" :size="16" />
      </div>
      <div class="spacer" />
      <div class="link">清空全部聊天记录</div>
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
  display: flex;
  flex-direction: column;
  padding: 16px 16px 0;
}
.card {
  display: flex;
  align-items: center;
  margin-bottom: 16px;
  padding: 14px 14px 14px 16px;
  border-radius: 10px;
  background: var(--wx-cell-bg);
}
.text {
  flex: 1;
  min-width: 0;
}
.title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 500;
}
.desc {
  margin-top: 4px;
  padding-left: 28px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--wx-text-2);
}
.arrow {
  flex: none;
  margin-left: 40px;
  color: var(--wx-text-3);
}
.spacer {
  flex: 1;
}
.link {
  padding: 24px 0 20px;
  text-align: center;
  font-size: 14px;
  color: var(--wx-link);
}
</style>
