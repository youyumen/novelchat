<script setup lang="ts">
import { useRoute, useRouter } from 'vue-router'
import Icon from './Icon.vue'

const TABS = [
  { path: '/chats', label: '微信', icon: 'tab-chats' },
  { path: '/contacts', label: '通讯录', icon: 'tab-contacts' },
  { path: '/discover', label: '发现', icon: 'tab-discover' },
  { path: '/me', label: '我', icon: 'tab-me' },
]
const route = useRoute()
const router = useRouter()
</script>

<template>
  <nav class="tabbar">
    <button
      v-for="t in TABS"
      :key="t.path"
      type="button"
      class="tab"
      :class="{ on: route.path === t.path }"
      @click="router.replace(t.path)"
    >
      <Icon :name="route.path === t.path ? t.icon + '-on' : t.icon" :size="28" />
      <span>{{ t.label }}</span>
    </button>
  </nav>
</template>

<style scoped>
.tabbar {
  flex: none;
  display: flex;
  height: 56px;
  padding-bottom: env(safe-area-inset-bottom); /* 安卓手势条 */
  background: var(--wx-bar-bg);
  border-top: 0.5px solid var(--wx-line);
}
.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 2px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wx-text);
  font-family: inherit;
  font-size: 10px;
}
.tab.on {
  color: var(--wx-green);
}
</style>
