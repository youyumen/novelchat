<script setup lang="ts">
import { useBackClose } from '../back'

/** 从底部弹出的菜单（微信的样子）：上面可选一段灰字说明，一行行按钮，隔开一点是"取消"。点遮罩也是取消 */
defineProps<{ tip?: string; items: { text: string; danger?: boolean }[] }>()
const emit = defineEmits<{ pick: [index: number]; close: [] }>()
useBackClose(() => emit('close'))
</script>

<template>
  <div class="mask" @click.self="emit('close')">
    <div class="sheet">
      <div v-if="tip" class="tip">{{ tip }}</div>
      <button
        v-for="(item, i) in items"
        :key="item.text"
        type="button"
        class="item"
        :class="{ danger: item.danger }"
        @click="emit('pick', i)"
      >
        {{ item.text }}
      </button>
      <div class="gap" />
      <button type="button" class="item" @click="emit('close')">取消</button>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  background: var(--wx-mask);
}
.sheet {
  overflow: hidden;
  padding-bottom: env(safe-area-inset-bottom); /* 安卓手势条 */
  border-radius: 12px 12px 0 0;
  background: var(--wx-cell-bg);
}
.tip {
  padding: 16px 24px;
  border-bottom: 0.5px solid var(--wx-line);
  font-size: 14px;
  line-height: 1.5;
  text-align: center;
  color: var(--wx-text-2);
}
.item {
  display: block;
  width: 100%;
  height: 56px;
  padding: 0;
  border: 0;
  border-bottom: 0.5px solid var(--wx-line);
  background: var(--wx-cell-bg);
  font: inherit;
  font-size: 17px;
  color: var(--wx-text);
}
.item:last-child {
  border-bottom: 0;
}
.item.danger {
  color: var(--wx-red);
}
.gap {
  height: 8px;
  background: var(--wx-page-bg);
}
</style>
