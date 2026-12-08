<script setup lang="ts">
import { formatFileSize, formatMonthLabel } from '../../../core/read/display'
import Icon from '../components/Icon.vue'
import SearchHeader from '../components/SearchHeader.vue'
import { useBookPage } from '../useBookPage'

/**
 * 文件（查找聊天记录 → 文件）：照新版微信按类别看的样子，上面一排类别，"文件"选中。
 * 只有一个文件：导入的那本 txt 或 epub（同一个图标，计划 12），点了进章节列表。其他类别点了没反应。
 */
const { reading, router, bookId, ready } = useBookPage()
const TABS = ['全部', '图片与视频', '文件', '链接', '音乐与音频']
</script>

<template>
  <div class="page status-white">
    <SearchHeader white />
    <div class="tabs">
      <span v-for="t in TABS" :key="t" class="tab" :class="{ on: t === '文件' }">{{ t }}</span>
    </div>
    <div v-if="ready && reading.file" class="scroll">
      <div class="month">{{ formatMonthLabel(reading.file.importedAt, Date.now()) }}</div>
      <div class="row" @click="router.push(`/chat/${bookId}/chapters`)">
        <Icon name="file-txt" :size="44" />
        <div class="text">
          <div class="name">{{ reading.file.name }}</div>
          <div class="meta">{{ formatFileSize(reading.file.size) }}</div>
        </div>
      </div>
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
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
}
.month {
  padding: 16px 16px 8px;
  font-size: 15px;
  font-weight: 600;
}
.row {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
}
.text {
  flex: 1;
  min-width: 0;
}
.name {
  font-size: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.meta {
  margin-top: 4px;
  font-size: 13px;
  color: var(--wx-text-3);
}
</style>
