<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import FoundList from '../components/FoundList.vue'
import NavBar from '../components/NavBar.vue'
import { useBookPage } from '../useBookPage'

/**
 * 按群成员查找 → 点了一个人（2026-12-14，照安卓微信 2026-05 的截图，标题还是"按群成员查找"）：
 * 他在群里显示着的全部消息，新的在前；你自己（who 是 me）就是你发的感言、书签和指令。点一条进群聊，停在那一条
 */
const { reading, router, bookId, ready } = useBookPage()
const route = useRoute()
const who = computed(() => String(route.params.who ?? ''))
const found = computed(() => (ready.value ? reading.messagesBy(who.value) : []))

function show(messageId: number): void {
  void router.push({ path: `/chat/${bookId.value}`, query: { msg: String(messageId) } })
}
</script>

<template>
  <div class="page">
    <NavBar title="按群成员查找" back />
    <FoundList v-if="ready" :found="found" @open="show" />
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
</style>
