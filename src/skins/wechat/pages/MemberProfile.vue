<script setup lang="ts">
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import Icon from '../components/Icon.vue'
import NavBar from '../components/NavBar.vue'
import { useAvatarSrc } from '../useAvatarSrc'
import { useBookPage } from '../useBookPage'

/**
 * 人物资料：群里单击人物头像、聊天信息里点成员进来。照真安卓微信里"不是好友的群成员"的资料页：
 * 头像、大字名字；"朋友资料"一行、"添加到通讯录"（都还没反应）。点头像进黑底"头像"页，在那里换头像。
 */
const { reading, router, bookId, ready } = useBookPage()
const route = useRoute()
const charId = computed(() => String(route.params.charId ?? ''))
const person = computed(() => (ready.value ? reading.character(charId.value) : undefined))
const avatars = useAvatarSrc()
const avatar = computed(() => (person.value ? avatars.of(person.value) : ''))
</script>

<template>
  <div class="page">
    <NavBar class="nav-white" back>
      <template #right>
        <button type="button"><Icon name="more" :size="24" /></button>
      </template>
    </NavBar>
    <template v-if="person">
      <div class="head">
        <img class="av" :src="avatar" alt="" @click="router.push(`/chat/${bookId}/member/${charId}/avatar`)" />
        <div class="info">
          <div class="name">{{ person.name }}</div>
        </div>
      </div>
      <div class="group">
        <div class="row"><span class="title">朋友资料</span><Icon class="arrow" name="chevron-right" :size="16" /></div>
      </div>
      <div class="group">
        <button type="button" class="action">添加到通讯录</button>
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
.nav-white {
  background: var(--wx-cell-bg);
}
.head {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 24px 32px;
  background: var(--wx-cell-bg);
}
.av {
  flex: none;
  width: 64px;
  height: 64px;
  border-radius: 6px;
  object-fit: cover;
}
.info {
  min-width: 0;
}
.name {
  font-size: 20px;
  font-weight: 600;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.group {
  margin-top: 8px;
  background: var(--wx-cell-bg);
}
.head + .group {
  margin-top: 0;
  border-top: 0.5px solid var(--wx-line);
}
.row {
  display: flex;
  align-items: center;
  height: 56px;
  margin-left: 24px;
  padding-right: 16px;
  font-size: 17px;
}
.title {
  flex: 1;
  font-size: 16px;
  font-weight: 600;
}
.arrow {
  color: var(--wx-text-3);
}
.action {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 56px;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 17px;
  font-weight: 500;
  color: var(--wx-link);
}
</style>
