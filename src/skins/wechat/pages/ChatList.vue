<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { tooLargeMessage } from '../../../core/import/prepare'
import { formatListTime } from '../../../core/read/fakeTime'
import { pickBookFile } from '../../../platform/pickFile'
import { useFriendsStore } from '../../../stores/friends'
import { useLibraryStore } from '../../../stores/library'
import { characterAvatar } from '../avatar'
import { useAvatarSrc } from '../useAvatarSrc'
import { chatRows } from '../chatRows'
import Dialog from '../components/Dialog.vue'
import GroupAvatar from '../components/GroupAvatar.vue'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import PopupMenu from '../components/PopupMenu.vue'
import { TEAM_ID, TEAM_NAME } from '../team'

const library = useLibraryStore()
const friends = useFriendsStore()
const router = useRouter()
const avatars = useAvatarSrc()
const menuOpen = ref(false)
const message = ref('')
const now = ref(Date.now())

const refresh = () => {
  now.value = Date.now()
  void library.refresh()
  void friends.refresh()
}
const onVisibility = () => {
  if (document.visibilityState === 'visible') refresh()
}
onMounted(() => {
  refresh()
  document.addEventListener('visibilitychange', onVisibility)
})
onUnmounted(() => document.removeEventListener('visibilitychange', onVisibility))

/** 群、朋友的私聊按时间排，微信团队永远最后（计划 8） */
const rows = computed(() => chatRows(library.books, friends.list, friends.lastDms, friends.introAt))

/** ⊕ → 发起群聊：选 txt 或 epub，太大直接提示（txt 20MB、epub 100MB），否则去改群名 */
async function pick(): Promise<void> {
  const file = await pickBookFile()
  if (!file) return
  const tooLarge = tooLargeMessage(file.name, file.size)
  if (tooLarge !== null) {
    message.value = tooLarge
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
      <template v-for="r in rows" :key="r.key">
        <div v-if="r.kind === 'book'" class="row" @click="router.push('/chat/' + r.book.id)">
          <GroupAvatar :srcs="avatars.group(r.book.members)" :size="44" />
          <div class="body">
            <div class="top">
              <span class="name">{{ r.book.groupName }}({{ r.book.memberCount }})</span>
              <span class="time">{{ formatListTime(r.book.lastReadAt, now) }}</span>
            </div>
            <div class="preview">{{ r.book.preview }}</div>
          </div>
        </div>
        <div v-else-if="r.kind === 'friend'" class="row" @click="router.push('/dm/' + r.friend.id)">
          <img class="av" :src="characterAvatar({ isNarrator: false, colorIndex: r.friend.avatar })" alt="" />
          <div class="body">
            <div class="top">
              <span class="name">{{ r.friend.name }}</span>
              <span class="time">{{ formatListTime(r.at, now) }}</span>
            </div>
            <div class="preview">{{ r.preview }}</div>
          </div>
        </div>
        <div v-else class="row" @click="router.push('/dm/' + TEAM_ID)">
          <span class="av"><Icon name="team-logo" :size="44" /></span>
          <div class="body">
            <div class="top">
              <span class="name">{{ TEAM_NAME }}</span>
              <span class="time">{{ formatListTime(r.at, now) }}</span>
            </div>
            <div class="preview">{{ r.preview }}</div>
          </div>
        </div>
      </template>
    </div>
    <PopupMenu :open="menuOpen" @close="menuOpen = false" @pick="pick" @add-friend="router.push('/add-friend')" />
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
.av {
  flex: none;
  display: block;
  width: 44px;
  height: 44px;
  border-radius: 5px;
  object-fit: cover;
  overflow: hidden;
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
