<script setup lang="ts">
import { computed, nextTick, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { goBack } from '../goBack'
import Icon from '../components/Icon.vue'

/** 添加朋友 → 搜索（计划 8）：打了字出现"搜索：某某"，点它看这个人的资料 */
const router = useRouter()
const NAME_MAX = 16
const text = ref('')
const input = ref<HTMLInputElement | null>(null)
const name = computed(() => text.value.trim())

onMounted(async () => {
  await nextTick()
  input.value?.focus()
})

function open(): void {
  if (name.value === '') return
  void router.push({ path: '/contact/new', query: { name: name.value } })
}
</script>

<template>
  <div class="page">
    <header class="head">
      <label class="box">
        <Icon name="search" :size="18" />
        <input ref="input" v-model="text" class="input" :maxlength="NAME_MAX" placeholder="账号/手机号" @keydown.enter="open" />
        <button v-if="text" type="button" class="clear" @click="text = ''"><Icon name="close" :size="12" /></button>
      </label>
      <button type="button" class="cancel" @click="goBack(router)">取消</button>
    </header>
    <div v-if="name" class="row" @click="open">
      <span class="sq"><Icon name="add-friend" :size="24" /></span>
      <div class="body">
        搜索：<span class="hit">{{ name }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--wx-page-bg);
}
.head {
  display: flex;
  align-items: center;
  gap: 4px;
  height: 52px;
  padding: 0 0 0 12px;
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
.input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  font: inherit;
  font-size: 17px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.input::placeholder {
  color: var(--wx-text-3);
}
.clear {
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
  height: 52px;
  padding: 0 12px;
  border: 0;
  background: none;
  font: inherit;
  font-size: 17px;
  color: var(--wx-link);
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  height: 64px;
  padding: 0 16px;
  background: var(--wx-cell-bg);
}
.sq {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 40px;
  height: 40px;
  border-radius: 4px;
  background: var(--wx-green);
  color: var(--wx-on-green);
}
.body {
  flex: 1;
  min-width: 0;
  font-size: 17px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.hit {
  color: var(--wx-green);
}
</style>
