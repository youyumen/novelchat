<script setup lang="ts">
import { useBackClose } from '../back'

/** 微信样子的提示框：一段话和一个按钮 */
withDefaults(defineProps<{ message: string; button?: string }>(), { button: '确定' })
const emit = defineEmits<{ close: [] }>()
useBackClose(() => emit('close')) // 按返回和点按钮一样
</script>

<template>
  <div class="mask">
    <div class="box">
      <div class="message">{{ message }}</div>
      <button class="button" type="button" @click="$emit('close')">{{ button }}</button>
    </div>
  </div>
</template>

<style scoped>
.mask {
  position: absolute;
  inset: 0;
  z-index: 30;
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--wx-mask);
}
.box {
  width: min(320px, calc(100% - 64px));
  border-radius: 12px;
  overflow: hidden;
  background: var(--wx-cell-bg);
}
.message {
  padding: 32px 24px;
  font-size: 17px;
  line-height: 1.4;
  text-align: center;
  word-break: break-word;
}
.button {
  display: block;
  width: 100%;
  height: 56px;
  padding: 0;
  border: 0;
  border-top: 0.5px solid var(--wx-line);
  background: none;
  font: inherit;
  font-size: 17px;
  font-weight: 600;
  color: var(--wx-green);
}
</style>
