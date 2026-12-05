<script setup lang="ts">
import TabBar from '../components/TabBar.vue'
</script>

<template>
  <div class="layout">
    <div class="view"><RouterView /></div>
    <TabBar />
  </div>
</template>

<style scoped>
.layout {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.view {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
</style>
