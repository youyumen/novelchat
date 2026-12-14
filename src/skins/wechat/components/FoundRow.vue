<script setup lang="ts">
import { computed } from 'vue'
import { bubbleText, highlightParts } from '../../../core/read/display'
import { formatListTime } from '../../../core/read/fakeTime'
import type { FoundMessage } from '../../../engine/timeline'
import { useReadingStore } from '../../../stores/reading'
import { SOMEONE_AVATAR } from '../avatar'
import { useAvatarSrc } from '../useAvatarSrc'

/**
 * 查找聊天记录里找到的一条（2026-12-14，照安卓微信"按群成员查找"的截图）：
 * 左边头像，右边上面名字、最右时间，下面是消息（最多两行）；keyword 有的话关键字标绿。点了发 open
 */
const props = defineProps<{ found: FoundMessage; keyword?: string }>()
const emit = defineEmits<{ open: [] }>()
const reading = useReadingStore()
const avatars = useAvatarSrc()

const mine = computed(() => props.found.message.kind === 'mine')
const speaker = computed(() => {
  const id = props.found.message.speakerId
  return mine.value || !id ? undefined : reading.character(id)
})
const name = computed(() => (mine.value ? '我' : (speaker.value?.name ?? '某人')))
const avatar = computed(() => (mine.value ? avatars.me() : speaker.value ? avatars.of(speaker.value) : SOMEONE_AVATAR))
const time = computed(() => formatListTime(props.found.time, Date.now()))
const parts = computed(() => highlightParts(bubbleText(props.found.message), props.keyword ?? ''))
</script>

<template>
  <div class="row" @click="emit('open')">
    <img class="av" :src="avatar" alt="" />
    <div class="body">
      <div class="top">
        <span class="name">{{ name }}</span>
        <span class="time">{{ time }}</span>
      </div>
      <div class="text">
        <span v-for="(p, i) in parts" :key="i" :class="{ hit: p.hit }">{{ p.text }}</span>
      </div>
    </div>
  </div>
</template>

<style scoped>
.row {
  display: flex;
  align-items: flex-start;
  padding-left: 16px;
  background: var(--wx-cell-bg);
}
.av {
  flex: none;
  width: 40px;
  height: 40px;
  margin: 12px 12px 0 0;
  border-radius: 4px;
  object-fit: cover;
}
.body {
  flex: 1;
  min-width: 0;
  padding: 12px 16px 12px 0;
  border-bottom: 0.5px solid var(--wx-line);
}
.top {
  display: flex;
  align-items: baseline;
  gap: 8px;
}
.name {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-size: 14px;
  color: var(--wx-text-3);
}
.time {
  flex: none;
  font-size: 12px;
  color: var(--wx-text-3);
}
.text {
  margin-top: 4px;
  display: -webkit-box;
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  overflow: hidden;
  font-size: 16px;
  line-height: 1.45;
  color: var(--wx-text);
  word-break: break-all;
}
.hit {
  color: var(--wx-green);
}
</style>
