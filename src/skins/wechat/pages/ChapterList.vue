<script setup lang="ts">
import { nextTick, ref, watch } from 'vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { useBookPage } from '../useBookPage'

/**
 * 章节列表（查找聊天记录 → 文件 → 打开 txt）：像打开 txt 的预览，标题是文件名，白底，一行一个章节名。
 * 读过的章绿色（往回翻、跳回前面也不变回来）、没进群的灰色；打开时把读到的那章滚到中间。点一章：跳章（设计文档 6.7），退回群里。
 */
const { reading, router, bookId, ready } = useBookPage()
const list = ref<HTMLElement | null>(null)

watch(
  ready,
  async (yes) => {
    if (!yes) return
    await nextTick()
    list.value?.querySelector('.current')?.scrollIntoView({ block: 'center' })
  },
  { immediate: true },
)

const jumping = ref(false)
async function jump(chapterId: string): Promise<void> {
  if (jumping.value) return
  jumping.value = true
  await reading.jumpTo(chapterId)
  // 只有一条路走到这里：群聊 → 聊天信息 → 查找聊天记录 → 文件 → 这里；直接打开的链接没有上一页
  if (history.state?.back) router.go(-4)
  else void router.replace(`/chat/${bookId.value}`)
}
</script>

<template>
  <div class="page">
    <NavBar :title="ready ? (reading.file?.name ?? '') : ''" back>
      <template #right>
        <button type="button"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <div v-if="ready" ref="list" class="scroll">
      <div
        v-for="c in reading.chapters"
        :key="c.id"
        class="line"
        :class="{ current: c.current, read: c.read, out: !c.inGroup }"
        @click="jump(c.id)"
      >
        {{ c.title }}
      </div>
    </div>
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
}
.scroll {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 0 32px;
  background: var(--wx-cell-bg);
}
.line {
  padding: 10px 20px;
  font-size: 16px;
  line-height: 1.6;
  color: var(--wx-text);
}
.line.out {
  color: var(--wx-text-3);
}
.line.read {
  color: var(--wx-green);
}
</style>
