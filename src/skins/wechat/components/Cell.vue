<script setup lang="ts">
import Icon from './Icon.vue'

/** strong：新版设置页的样子（字加粗、行矮一点）；danger：红字（退出群聊）；right 插槽放开关、二维码图标 */
defineProps<{ title: string; value?: string; arrow?: boolean; center?: boolean; strong?: boolean; danger?: boolean }>()
defineEmits<{ click: [] }>()
</script>

<template>
  <div class="cell" :class="{ center, strong, danger }" @click="$emit('click')">
    <div v-if="$slots.icon" class="icon"><slot name="icon" /></div>
    <div class="body">
      <span class="title">{{ title }}</span>
      <span v-if="value" class="value">{{ value }}</span>
      <slot name="right" />
      <Icon v-if="arrow && !center" class="arrow" name="chevron-right" :size="16" />
    </div>
  </div>
</template>

<style scoped>
.cell {
  display: flex;
  align-items: center;
  height: 56px;
  padding-left: 16px;
  background: var(--wx-cell-bg);
}
.icon {
  flex: none;
  display: flex;
  align-items: center;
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
.cell:last-child .body {
  border-bottom: 0;
}
.title {
  flex: 1;
  min-width: 0;
  font-size: 17px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.value {
  font-size: 17px;
  color: var(--wx-text-3);
}
.arrow {
  margin-left: 4px;
  color: var(--wx-text-3);
}
.center .title {
  text-align: center;
}
.strong {
  height: 52px;
}
.strong .title {
  font-weight: 600;
}
.strong .value {
  font-size: 15px;
}
.danger .title {
  color: var(--wx-red);
}
</style>
