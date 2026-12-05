<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { MAX_FILE_BYTES } from '../../../core/import/decode'
import { formatListTime } from '../../../core/read/fakeTime'
import { pickTxtFile } from '../../../platform/pickFile'
import { useLibraryStore } from '../../../stores/library'
import { groupAvatarSrcs } from '../avatar'
import Dialog from '../components/Dialog.vue'
import GroupAvatar from '../components/GroupAvatar.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import PopupMenu from '../components/PopupMenu.vue'

const library = useLibraryStore()
const router = useRouter()
const menuOpen = ref(false)
const message = ref('')
const now = ref(Date.now())

const refresh = () => {
  now.value = Date.now()
  void library.refresh()
}
const onVisibility = () => {
  if (document.visibilityState === 'visible') refresh()
}
onMounted(() => {
  refresh()
  document.addEventListener('visibilitychange', onVisibility)
})
onUnmounted(() => document.removeEventListener('visibilitychange', onVisibility))

/** ⊕ → 发起群聊：选 txt，太大直接提示，否则去改群名 */
async function pick(): Promise<void> {
  const file = await pickTxtFile()
  if (!file) return
  if (file.size > MAX_FILE_BYTES) {
    message.value = '文件超过 20MB，不能导入'
    return
  }
  library.startImport(file)
  void router.push('/rename')
}
</script>

<template>
  <div class="page">
    <NavBar title="微信">
      <template #right>
        <button type="button"><Icon name="search" :size="24" /></button>
        <button type="button" @click="menuOpen = true"><Icon name="plus-circle" :size="24" /></button>
      </template>
    </NavBar>
    <div class="list">
      <div v-for="book in library.books" :key="book.id" class="row" @click="router.push('/chat/' + book.id)">
        <GroupAvatar :srcs="groupAvatarSrcs(book.members)" :size="44" />
        <div class="body">
          <div class="top">
            <span class="name">{{ book.groupName }}({{ book.memberCount }})</span>
            <span class="time">{{ formatListTime(book.lastReadAt, now) }}</span>
          </div>
          <div class="preview">{{ book.preview }}</div>
        </div>
      </div>
    </div>
    <PopupMenu :open="menuOpen" @close="menuOpen = false" @pick="pick" />
    <Dialog v-if="message" :message="message" @close="message = ''" />
  </div>
</template>

<style scoped>
.page {
  min-height: 100%;
  display: flex;
  flex-direction: column;
}
.list {
  flex: 1;
  background: var(--wx-cell-bg);
}
.row {
  position: relative;
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 12px 16px;
}
.row::after {
  content: '';
  position: absolute;
  left: 72px;
  right: 0;
  bottom: 0;
  border-bottom: 0.5px solid var(--wx-line);
}
.body {
  flex: 1;
  min-width: 0;
}
.top {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.name {
  flex: 1;
  min-width: 0;
  font-size: 17px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.time {
  flex: none;
  font-size: 12px;
  color: var(--wx-text-3);
}
.preview {
  margin-top: 4px;
  min-height: 20px;
  font-size: 14px;
  color: var(--wx-text-3);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
