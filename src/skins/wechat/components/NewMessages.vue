<script setup lang="ts">
import Icon from './Icon.vue'

/** 右下角贴着右边的"N条新消息" */
defineProps<{ count: number }>()
defineEmits<{ click: [] }>()
</script>

<template>
  <button class="new" type="button" @click="$emit('click')">
    <Icon name="down-double" :size="14" />
    <span>{{ count }}条新消息</span>
  </button>
</template>

<style scoped>
.new {
  position: absolute;
  right: 0;
  bottom: 16px;
  z-index: 2;
  display: flex;
  align-items: center;
  gap: 4px;
  padding: 8px 14px 8px 16px;
  border: 0;
  border-radius: 20px 0 0 20px;
  background: var(--wx-cell-bg);
  font: inherit;
  font-size: 14px;
  color: var(--wx-green);
}
</style>
