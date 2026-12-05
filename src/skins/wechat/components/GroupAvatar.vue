<script setup lang="ts">
import { computed } from 'vue'
import { groupColumns, groupRows } from '../avatar'

const props = withDefaults(defineProps<{ srcs: string[]; size?: number }>(), { size: 44 })

const GAP = 1.5
/** 按行排：每行居中，格子挨个取 srcs */
const layout = computed(() => {
  const srcs = props.srcs.slice(0, 9)
  const cols = groupColumns(srcs.length)
  const cell = (props.size - 4 - GAP * (cols - 1)) / cols
  let i = 0
  const rows = groupRows(srcs.length).map((n) => {
    const row = srcs.slice(i, i + n)
    i += n
    return row
  })
  return { cell, rows }
})
</script>

<template>
  <div class="ga" :style="{ width: size + 'px', height: size + 'px' }">
    <div v-for="(row, r) in layout.rows" :key="r" class="row">
      <img v-for="(s, c) in row" :key="c" :src="s" :style="{ width: layout.cell + 'px', height: layout.cell + 'px' }" alt="" />
    </div>
  </div>
</template>

<style scoped>
.ga {
  flex: none;
  box-sizing: border-box;
  padding: 2px;
  border-radius: 5px;
  background: var(--wx-avatar-bg);
  display: flex;
  flex-direction: column;
  justify-content: center;
  align-items: center;
  gap: 1.5px;
  overflow: hidden;
}
.row {
  display: flex;
  justify-content: center;
  gap: 1.5px;
}
img {
  display: block;
  border-radius: 1px;
  object-fit: cover;
}
</style>
