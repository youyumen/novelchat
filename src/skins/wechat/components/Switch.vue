<script setup lang="ts">
/** 微信的开关。第一版只显示，点了不动（设计文档第 7 节：没做的开关一直是原来的样子） */
defineProps<{ on?: boolean }>()
</script>

<template>
  <span class="switch" :class="{ on }"><i /></span>
</template>

<style scoped>
.switch {
  position: relative;
  display: block;
  flex: none;
  width: 50px;
  height: 30px;
  border-radius: 15px;
  background: var(--wx-switch-off);
}
.switch.on {
  background: var(--wx-green);
}
.switch i {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--wx-cell-bg);
  box-shadow: 0 1px 3px var(--wx-shadow);
}
.on i {
  left: 22px;
}
</style>
