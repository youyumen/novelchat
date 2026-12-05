<script setup lang="ts">
import { useBackClose } from '../back'
import Icon from './Icon.vue'

/**
 * 删除朋友的确认框（计划 8，照真微信）：从底部弹出的白框，提示、"删除联系人同时清空聊天记录"（一直勾着）、取消 / 删除。
 * 点遮罩、返回键是取消
 */
defineProps<{ name: string }>()
const emit = defineEmits<{ confirm: []; close: [] }>()
useBackClose(() => emit('close'))
</script>

<template>
  <div class="mask" @click.self="emit('close')">
    <div class="sheet">
      <div class="title">即将删除联系人"{{ name }}"</div>
      <div class="sub">删除后对方不会收到通知</div>
      <div class="check">
        <span class="dot"><Icon name="check" :size="11" /></span>
        删除联系人同时清空聊天记录
      </div>
      <div class="buttons">
        <button type="button" class="btn" @click="emit('close')">取消</button>
        <button type="button" class="btn danger" @click="emit('confirm')">删除</button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.mask {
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
.check {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  margin-top: 24px;
  font-size: 14px;
  color: var(--wx-text-2);
}
.dot {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 16px;
  height: 16px;
  border-radius: 50%;
  background: var(--wx-green);
  color: var(--wx-on-green);
}
.buttons {
  display: flex;
  justify-content: center;
  gap: 16px;
  margin-top: 16px;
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
.danger {
  background: var(--wx-red);
  color: var(--wx-on-green);
}
</style>
