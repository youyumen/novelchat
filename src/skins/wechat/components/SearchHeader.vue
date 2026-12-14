<script setup lang="ts">
import { useRouter } from 'vue-router'
import { goBack } from '../goBack'
import Icon from './Icon.vue'

/**
 * 查找聊天记录那种页面的顶上：圆角搜索框 + 右边"取消"（返回）。打的字用 v-model 拿（查找聊天记录按它搜，2026-12-14），有字时右边一个 ⊗ 清空。
 * white：页面是白底（按类别看的页面），搜索框就是灰的；不然页面灰底、搜索框白的。
 */
defineProps<{ white?: boolean }>()
const router = useRouter()
const text = defineModel<string>({ default: '' })
</script>

<template>
  <header class="head" :class="{ white }">
    <label class="box">
      <Icon name="search" :size="18" />
      <input v-model="text" class="input" placeholder="搜索" />
      <button v-if="text" type="button" class="clear" @click="text = ''"><Icon name="close" :size="12" /></button>
    </label>
    <button type="button" class="cancel" @click="goBack(router)">取消</button>
  </header>
</template>

<style scoped>
.head {
  flex: none;
  display: flex;
  align-items: center;
  height: 56px;
  padding-left: 12px;
  background: var(--wx-page-bg);
}
.box {
  flex: 1;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 6px;
  height: 36px;
  padding: 0 10px;
  border-radius: 6px;
  background: var(--wx-cell-bg);
  color: var(--wx-text-3);
}
.white {
  background: var(--wx-cell-bg);
}
.white .box {
  background: var(--wx-page-bg);
}
.input {
  flex: 1;
  min-width: 0;
  border: 0;
  outline: none;
  background: transparent;
  font: inherit;
  font-size: 16px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.input::placeholder {
  color: var(--wx-text-3);
}
.clear {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--wx-text-3);
  color: var(--wx-cell-bg);
}
.cancel {
  flex: none;
  padding: 0 16px 0 14px;
  border: 0;
  background: transparent;
  font: inherit;
  font-size: 16px;
  color: var(--wx-link);
}
</style>
