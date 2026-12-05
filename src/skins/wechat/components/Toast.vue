<script setup lang="ts">
import { useBackBlock } from '../back'
import Icon from './Icon.vue'

/**
 * 屏幕中间的深色小框：loading 是转圈加"正在加载..."，挡住点击；
 * success / fail 是对勾、叹号加一句话（由用的地方负责 2 秒后收起）。
 */
const props = defineProps<{ icon: 'loading' | 'success' | 'fail'; text?: string }>()
useBackBlock(() => props.icon === 'loading') // 正在加载时按返回不动
</script>

<template>
  <div class="mask" :class="{ block: icon === 'loading' }">
    <div class="toast">
      <Icon v-if="icon === 'loading'" class="spin" name="spinner" :size="36" />
      <Icon v-else :name="icon === 'success' ? 'check' : 'alert'" :size="40" />
      <div class="text">{{ text ?? (icon === 'loading' ? '正在加载...' : '') }}</div>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: absolute;
  inset: 0;
  z-index: 40;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
}
.mask.block {
  pointer-events: auto;
}
.toast {
  width: 120px;
  min-height: 120px;
  box-sizing: border-box;
  padding: 24px 8px 16px;
  border-radius: 12px;
  background: var(--wx-toast-bg);
  color: var(--wx-on-green);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}
.text {
  font-size: 14px;
  text-align: center;
}
.spin {
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
