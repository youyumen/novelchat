<script setup lang="ts">
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'

defineProps<{ title?: string; back?: boolean }>()
const router = useRouter()

/** 有上一页就退回去，没有（刷新过）就回聊天列表 */
function goBack(): void {
  if (history.state?.back) router.back()
  else void router.replace('/chats')
}
</script>

<template>
  <header class="nav">
    <div class="left">
      <button v-if="back" class="btn" type="button" @click="goBack"><Icon name="back" :size="24" /></button>
      <slot name="left" />
    </div>
    <div class="title">{{ title }}</div>
    <div class="right"><slot name="right" /></div>
  </header>
</template>

<style scoped>
.nav {
  position: sticky;
  top: 0;
  z-index: 5;
  flex: none;
  display: flex;
  align-items: center;
  height: 44px;
  background: var(--wx-page-bg);
}
.left,
.right {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
}
.left {
  padding-left: 8px;
}
.right {
  justify-content: flex-end;
  padding-right: 14px;
  gap: 4px;
}
.title {
  flex: none;
  max-width: 60%;
  font-size: 17px;
  font-weight: 500;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.btn {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-left: -8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wx-text);
}
.right :slotted(button) {
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  height: 44px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wx-text);
}
</style>
