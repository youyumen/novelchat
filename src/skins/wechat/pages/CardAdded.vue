<script setup lang="ts">
import { useRouter } from 'vue-router'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { goBack } from '../goBack'

/** 添加银行卡成功（计划 7）：照安卓微信的样子（白底；绿色对勾、"已添加"；下面一个"完成"）。点完成回银行卡页 */
const router = useRouter()
</script>

<template>
  <div class="page status-white">
    <NavBar class="nav-white" />
    <div class="body">
      <span class="check"><Icon name="check" :size="30" /></span>
      <div class="title">已添加</div>
      <div class="spacer" />
      <button class="done" type="button" @click="goBack(router)">完成</button>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--wx-cell-bg);
}
.nav-white {
  background: var(--wx-cell-bg);
}
.body {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48px 0 96px;
}
.check {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: var(--wx-green);
  color: var(--wx-on-green);
}
.title {
  margin-top: 24px;
  font-size: 18px;
}
.spacer {
  flex: 1;
}
.done {
  width: 170px;
  height: 44px;
  border: 0;
  border-radius: 6px;
  background: #f2f2f2;
  color: var(--wx-text);
  font: inherit;
  font-size: 16px;
  font-weight: 600;
}
</style>
