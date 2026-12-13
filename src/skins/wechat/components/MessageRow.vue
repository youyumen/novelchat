<script setup lang="ts">
import { computed } from 'vue'
import { bubbleText } from '../../../core/read/display'
import type { CharacterRow, MessageRow } from '../../../db/schema'
import type { ChatImage } from '../../../stores/reading'
import { SOMEONE_AVATAR } from '../avatar'
import { chatImageBox } from '../chatImage'
import { useAvatarSrc } from '../useAvatarSrc'
import Icon from './Icon.vue'

/**
 * 群聊里的一条消息：左边是人物（头像、名字、气泡），右边是你（气泡、头像，可能带转圈或红色感叹号）。
 * 插图（计划 12）：小助手的头像和名字，下面是图（没有气泡底色和小尖角），点了 openImage。
 * 双击头像（0.3 秒内点两下）是拍一拍，发 pat；单击（0.3 秒内没有第二下）进资料页，发 open
 */
const props = defineProps<{ message: MessageRow; speaker?: CharacterRow; image?: ChatImage | null }>()
const emit = defineEmits<{ retry: []; pat: []; open: []; openImage: [] }>()

const mine = computed(() => props.message.kind === 'mine')
const text = computed(() => bubbleText(props.message))
const name = computed(() => props.speaker?.name ?? '某人')
const avatars = useAvatarSrc()
const avatar = computed(() => (props.speaker ? avatars.of(props.speaker) : SOMEONE_AVATAR))
/** 插图在聊天里的大小；还没读出来时先是这么大的灰块 */
const box = computed(() => chatImageBox(props.image?.width ?? 0, props.image?.height ?? 0))

const DOUBLE_TAP_MS = 300
let lastTap = 0
let single: ReturnType<typeof setTimeout> | undefined
/** 点一下等 0.3 秒：没有第二下就是单击（进资料页，发 open），有就是拍一拍 */
function tapAvatar(): void {
  const now = Date.now()
  clearTimeout(single)
  if (now - lastTap <= DOUBLE_TAP_MS) {
    lastTap = 0
    emit('pat')
  } else {
    lastTap = now
    single = setTimeout(() => emit('open'), DOUBLE_TAP_MS)
  }
}
</script>

<template>
  <div v-if="mine" class="msg mine">
    <div class="state">
      <Icon v-if="message.sendState === 'sending'" class="spin" name="spinner" :size="16" />
      <button v-else-if="message.sendState === 'failed'" class="failed" type="button" @click="emit('retry')">!</button>
    </div>
    <div class="bubble">{{ text }}</div>
    <img class="av" :src="avatars.me()" alt="" @click="tapAvatar" />
  </div>
  <div v-else class="msg">
    <img class="av" :src="avatar" alt="" @click="tapAvatar" />
    <div class="col">
      <div class="who">{{ name }}</div>
      <div
        v-if="message.kind === 'image'"
        class="pic"
        :style="{ width: `${box.width}px`, height: `${box.height}px` }"
        @click="emit('openImage')"
      >
        <img v-if="image" :src="image.src" alt="" draggable="false" />
      </div>
      <div v-else class="bubble">{{ text }}</div>
    </div>
  </div>
</template>

<style scoped>
.msg {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 10px 12px;
}
.mine {
  justify-content: flex-end;
}
.av {
  flex: none;
  display: block;
  width: 40px;
  height: 40px;
  border-radius: 4px;
  object-fit: cover;
  touch-action: manipulation; /* 双击是拍一拍，不放大页面 */
}
.col {
  min-width: 0;
}
.who {
  margin: -2px 0 4px 2px;
  font-size: 12px;
  color: var(--wx-name);
}
.bubble {
  position: relative;
  box-sizing: border-box;
  max-width: calc(min(100vw, 480px) - 132px);
  padding: 9px 12px;
  border-radius: 4px;
  background: var(--wx-bubble-other);
  font-size: 17px;
  line-height: 1.4;
  white-space: pre-wrap;
  word-break: break-word;
}
.bubble::before {
  content: '';
  position: absolute;
  top: 14px;
  left: -4px;
  width: 10px;
  height: 10px;
  background: inherit;
  transform: rotate(45deg);
}
.mine .bubble {
  background: var(--wx-bubble-mine);
}
.mine .bubble::before {
  left: auto;
  right: -4px;
}
.pic {
  overflow: hidden;
  border-radius: 4px;
  background: var(--wx-image-bg);
}
.pic img {
  display: block;
  width: 100%;
  height: 100%;
  object-fit: cover; /* 特别细长的图居中裁掉多出来的 */
  -webkit-touch-callout: none;
}
.state {
  align-self: center;
  display: flex;
  align-items: center;
  color: var(--wx-text-3);
}
.failed {
  width: 20px;
  height: 20px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--wx-red);
  color: var(--wx-on-green);
  font: inherit;
  font-size: 14px;
  font-weight: 700;
  line-height: 20px;
}
.spin {
  animation: spin 0.9s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
</style>
