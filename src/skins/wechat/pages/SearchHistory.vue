<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import FoundList from '../components/FoundList.vue'
import SearchHeader from '../components/SearchHeader.vue'
import { useBookPage } from '../useBookPage'

/**
 * 查找聊天记录（设计文档第 7 节）：照真安卓微信（2026-05 的截图）列出"搜索指定内容"的每一类，能点的是"群成员"和"文件"。
 * 搜索框打了字：上面一排类别（"全部"选中，别的点了没反应），下面是群里显示着的、含这个词的消息，新的在前，关键字绿色；
 * 点一条进群聊，停在那一条（2026-12-14）。打的字记在地址里，从群里退回来还在
 */
const { reading, router, bookId, ready } = useBookPage()
const route = useRoute()

const KINDS = ['群成员', '日期', '图片与视频', '文件', '链接', '音乐与音频', '交易', '小程序', '视频号', '名片', '位置', '笔记', '商品与小店', '礼物', '表情']
const TABS = ['全部', '图片与视频', '文件', '链接', '音乐与音频']

function open(kind: string): void {
  if (kind === '群成员') void router.push(`/chat/${bookId.value}/search/members`)
  if (kind === '文件') void router.push(`/chat/${bookId.value}/files`)
}

const keyword = ref(typeof route.query.q === 'string' ? route.query.q : '')
watch(keyword, (q) => void router.replace({ query: q ? { q } : {} }))
const searching = computed(() => keyword.value.trim() !== '')
const found = computed(() => (ready.value && searching.value ? reading.search(keyword.value) : []))

function show(messageId: number): void {
  void router.push({ path: `/chat/${bookId.value}`, query: { msg: String(messageId) } })
}
</script>

<template>
  <div class="page" :class="{ 'status-white': searching, white: searching }">
    <SearchHeader v-model="keyword" :white="searching" />
    <template v-if="ready && searching">
      <div class="tabs">
        <span v-for="t in TABS" :key="t" class="tab" :class="{ on: t === '全部' }">{{ t }}</span>
      </div>
      <FoundList :found="found" :keyword="keyword" @open="show" />
    </template>
    <template v-else-if="ready">
      <div class="title">搜索指定内容</div>
      <div class="grid">
        <button v-for="k in KINDS" :key="k" type="button" class="kind" @click="open(k)">{{ k }}</button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.page.white {
  background: var(--wx-cell-bg);
}
.title {
  margin-top: 40px;
  font-size: 14px;
  text-align: center;
  color: var(--wx-text-3);
}
.grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  row-gap: 20px;
  width: 280px;
  margin: 24px auto 0;
}
.kind {
  padding: 0;
  border: 0;
  background: transparent;
  font: inherit;
  font-size: 15px;
  color: var(--wx-link);
}
.tabs {
  flex: none;
  display: flex;
  gap: 24px;
  padding: 0 16px;
  overflow-x: auto;
  white-space: nowrap;
  border-bottom: 0.5px solid var(--wx-line);
}
.tab {
  position: relative;
  padding: 10px 0 12px;
  font-size: 15px;
  color: var(--wx-text-2);
}
.tab.on {
  font-weight: 600;
  color: var(--wx-text);
}
.tab.on::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: 0;
  width: 24px;
  height: 2px;
  margin-left: -12px;
  border-radius: 1px;
  background: var(--wx-text);
}
</style>
