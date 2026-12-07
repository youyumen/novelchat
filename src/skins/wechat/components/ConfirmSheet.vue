<script setup lang="ts">
import { useBackClose } from '../back'

/**
 * 从底部弹出的白色确认卡片（计划 10，样子和删除朋友的确认框一样）：大字、小字、取消 / 绿色的确认按钮。
 * 点遮罩、返回键是取消
 */
defineProps<{ title: string; sub?: string; confirm: string }>()
const emit = defineEmits<{ confirm: []; close: [] }>()
useBackClose(() => emit('close'))
</script>

<template>
  <div class="sheet-mask" @click.self="emit('close')">
    <div class="sheet">
      <div class="title">{{ title }}</div>
      <div v-if="sub" class="sub">{{ sub }}</div>
      <div class="buttons">
        <button type="button" class="btn" @click="emit('close')">取消</button>
        <button type="button" class="btn primary" @click="emit('confirm')">{{ confirm }}</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.sheet-mask {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: flex-end;
  background: var(--wx-mask);
}
.sheet {
  width: 100%;
  padding: 28px 24px 32px;
  border-radius: 12px 12px 0 0;
  background: var(--wx-cell-bg);
  text-align: center;
}
.title {
  font-size: 17px;
  font-weight: 500;
  word-break: break-all;
}
.sub {
  margin-top: 10px;
  font-size: 14px;
  color: var(--wx-text-2);
}
.buttons {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 40px;
}
.btn {
  width: 128px;
  height: 40px;
  border: 0;
  border-radius: 6px;
  background: var(--wx-page-bg);
  font: inherit;
  font-size: 17px;
  font-weight: 600;
  color: var(--wx-text);
}
.primary {
  background: var(--wx-green);
  color: var(--wx-on-green);
}
</style>
