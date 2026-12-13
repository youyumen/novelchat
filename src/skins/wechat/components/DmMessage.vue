<script setup lang="ts">
import { useAvatarSrc } from '../useAvatarSrc'

/** 私聊里的一条消息（计划 8）：对方在左边（头像、气泡，不显示名字），你在右边（气泡、你的头像） */
defineProps<{ text: string; mine?: boolean; avatar?: string }>()
const avatars = useAvatarSrc()
</script>

<template>
  <div v-if="mine" class="msg mine">
    <div class="bubble">{{ text }}</div>
    <img class="av" :src="avatars.me()" alt="" />
  </div>
  <div v-else class="msg">
    <img v-if="avatar" class="av" :src="avatar" alt="" />
    <slot v-else name="avatar" />
    <div class="bubble">{{ text }}</div>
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
</style>
