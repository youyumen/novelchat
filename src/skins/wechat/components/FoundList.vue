<script setup lang="ts">
import { ref, watch } from 'vue'
import type { FoundMessage } from '../../../engine/timeline'
import FoundRow from './FoundRow.vue'

/**
 * 查找聊天记录找到的消息列表（2026-12-14）：一次先画 100 条，滑到快到底再接着画（常见的字能找出几千条，全画出来手机会卡）。
 * 一条都没有写"无结果"。点一条发 open（消息 id）
 */
const props = defineProps<{ found: FoundMessage[]; keyword?: string }>()
const emit = defineEmits<{ open: [messageId: number] }>()

const STEP = 100
const shown = ref(STEP)
watch(
  () => props.found,
  () => (shown.value = STEP),
)
function onScroll(e: Event): void {
  const el = e.target as HTMLElement
  if (el.scrollHeight - el.scrollTop - el.clientHeight < 600 && shown.value < props.found.length) shown.value += STEP
}
</script>

<template>
  <div class="scroll" @scroll.passive="onScroll">
    <FoundRow v-for="f in found.slice(0, shown)" :key="f.message.id" :found="f" :keyword="keyword" @open="emit('open', f.message.id)" />
    <div v-if="found.length === 0" class="none">无结果</div>
  </div>
</template>

<style scoped>
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  background: var(--wx-cell-bg);
}
.none {
  margin-top: 40px;
  text-align: center;
  font-size: 14px;
  color: var(--wx-text-3);
}
</style>
