<script setup lang="ts">
import Cell from '../components/Cell.vue'
import CellGroup from '../components/CellGroup.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'

const GROUPS = [
  [{ title: '朋友圈', icon: 'moments', color: 'var(--wx-orange)' }],
  [{ title: '视频号、直播', icon: 'channels', color: 'var(--wx-orange)' }],
  [
    { title: '扫一扫', icon: 'scan', color: 'var(--wx-blue)' },
    { title: '听一听', icon: 'listen', color: 'var(--wx-blue)' },
  ],
  [
    { title: '看一看', icon: 'look', color: 'var(--wx-yellow)' },
    { title: '搜一搜', icon: 'search', color: 'var(--wx-red)' },
  ],
  [{ title: '附近', icon: 'nearby', color: 'var(--wx-blue)' }],
  [
    { title: '购物', icon: 'shop', color: 'var(--wx-red)' },
    { title: '游戏', icon: 'channels', color: 'var(--wx-blue)' },
  ],
  [{ title: '小程序', icon: 'miniapp', color: 'var(--wx-purple)' }],
]
</script>

<template>
  <NavBar title="发现">
    <template #right>
      <button type="button"><Icon name="search" :size="24" /></button>
    </template>
  </NavBar>
  <CellGroup v-for="(g, i) in GROUPS" :key="i">
    <Cell v-for="r in g" :key="r.title" :title="r.title" arrow>
      <template #icon>
        <span :style="{ color: r.color, display: 'flex' }"><Icon :name="r.icon" :size="24" /></span>
      </template>
    </Cell>
  </CellGroup>
</template>
