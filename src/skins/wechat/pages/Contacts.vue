<script setup lang="ts">
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'

const ROWS = [
  { title: '新的朋友', icon: 'new-friend', color: 'var(--wx-orange)' },
  { title: '仅聊天的朋友', icon: 'chat-only', color: 'var(--wx-orange)' },
  { title: '群聊', icon: 'group-chat', color: 'var(--wx-green)' },
  { title: '标签', icon: 'tag', color: 'var(--wx-blue)' },
  { title: '公众号', icon: 'official', color: 'var(--wx-blue)' },
]
</script>

<template>
  <NavBar title="通讯录">
    <template #right>
      <button type="button"><Icon name="search" :size="24" /></button>
      <button type="button"><Icon name="add-friend" :size="24" /></button>
    </template>
  </NavBar>
  <CellGroup>
    <Cell v-for="r in ROWS" :key="r.title" :title="r.title">
      <template #icon>
        <span class="sq" :style="{ background: r.color }"><Icon :name="r.icon" :size="24" /></span>
      </template>
    </Cell>
  </CellGroup>
</template>

<style scoped>
.sq {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 4px;
  color: var(--wx-on-green);
}
</style>
