<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import Icon from './Icon.vue'

/** 群聊底部输入栏：语音、输入框、表情、⊕；输入框有字时 ⊕ 换成绿色"发送"。回车发送，Shift+回车换行 */
const emit = defineEmits<{ send: [text: string] }>()
const text = ref('')
const box = ref<HTMLTextAreaElement | null>(null)
const hasText = computed(() => text.value.trim().length > 0)
/** 最多长到 4 行 */
const MAX_HEIGHT = 4 * 24 + 16

function grow(): void {
  const el = box.value
  if (!el) return
  el.style.height = 'auto'
  el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT)}px`
}

async function send(): Promise<void> {
  if (!hasText.value) return
  emit('send', text.value)
  text.value = ''
  await nextTick()
  grow()
}

function onKey(e: KeyboardEvent): void {
  if (e.shiftKey || e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  void send()
}
</script>

<template>
  <div class="bar">
    <Icon name="voice" :size="32" />
    <textarea ref="box" v-model="text" class="box" rows="1" @input="grow" @keydown.enter="onKey" />
    <Icon name="emoji" :size="32" />
    <button v-if="hasText" class="send" type="button" @click="send">发送</button>
    <Icon v-else name="plus-circle" :size="32" />
  </div>
</template>

<style scoped>
.bar {
  flex: none;
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: calc(56px + env(safe-area-inset-bottom));
  box-sizing: border-box;
  padding: 8px 10px calc(8px + env(safe-area-inset-bottom)); /* 安卓手势条 */
  border-top: 0.5px solid var(--wx-line);
  background: var(--wx-bar-bg);
  color: var(--wx-text);
}
.box {
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  height: 40px;
  padding: 8px;
  border: 0;
  border-radius: 4px;
  outline: none;
  resize: none;
  background: var(--wx-cell-bg);
  font: inherit;
  font-size: 17px;
  line-height: 24px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.send {
  flex: none;
  padding: 6px 12px;
  border: 0;
  border-radius: 4px;
  background: var(--wx-green);
  color: var(--wx-on-green);
  font: inherit;
  font-size: 14px;
}
</style>
