<script setup lang="ts">
import SearchHeader from '../components/SearchHeader.vue'
import { useBookPage } from '../useBookPage'

/** 查找聊天记录（设计文档第 7 节）：照真微信列出"搜索指定内容"的每一类，只有"文件"能点 */
const { router, bookId, ready } = useBookPage()

const KINDS = ['群成员', '日期', '图片与视频', '文件', '链接', '音乐与音频', '交易', '小程序', '视频号', '笔记', '商品与小店', '礼物']

function open(kind: string): void {
  if (kind === '文件') void router.push(`/chat/${bookId.value}/files`)
}
</script>

<template>
  <div class="page">
    <SearchHeader />
    <template v-if="ready">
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
</style>
