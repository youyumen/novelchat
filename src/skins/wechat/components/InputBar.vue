<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import Icon from './Icon.vue'

/**
 * 群聊底部输入栏：语音、输入框、表情、⊕；输入框有字时 ⊕ 换成绿色"发送"。回车发送，Shift+回车换行。
 * typing：点开输入框、打字时 true，发出去、输入框收起时 false（群聊用它暂停发消息，设计文档 6.6）
 * at：打字以后输入框里整条正好是一个"@"（群聊页弹"选择指令"，设计文档 6.8；私聊页不接）
 */
const emit = defineEmits<{ send: [text: string]; typing: [on: boolean]; at: [] }>()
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

function onInput(e: Event): void {
  grow()
  if (hasText.value) emit('typing', true)
  // 输入法正在拼字时 v-model 还没更新（text 还是"@"），不算；粘贴进来的"@"也不算
  const composing = (e.target as { composing?: boolean }).composing === true
  const pasted = (e as InputEvent).inputType === 'insertFromPaste'
  if (!composing && !pasted && text.value === '@') emit('at')
}

/**
 * 换成这段字，光标放在第 caret 个字后面（不给就放最后），拉起键盘（点了"选择指令"里的一行）。
 * 先在点击里同步 focus：安卓 WebView 里等一帧再 focus 可能不弹键盘
 */
async function fill(value: string, caret = value.length): Promise<void> {
  text.value = value
  box.value?.focus()
  await nextTick()
  grow()
  box.value?.setSelectionRange(caret, caret)
}
/** 拉起键盘，光标放在最后（"选择指令"收起时） */
function focus(): void {
  const el = box.value
  if (!el) return
  el.focus()
  el.setSelectionRange(el.value.length, el.value.length)
}
/** 收起键盘（弹出"选择指令"时） */
function blur(): void {
  box.value?.blur()
}
defineExpose({ fill, focus, blur })

async function send(): Promise<void> {
  if (!hasText.value) return
  emit('send', text.value)
  emit('typing', false)
  text.value = ''
  await nextTick()
  grow()
}

/**
 * 安卓按返回键收起键盘时，输入框还有焦点：看到可见高度缩下去又涨回来，就当键盘收起了，让输入框失去焦点。
 * fullHeight：没打字时的可见高度；shrunk：打字时缩下去过（弹出了键盘）
 */
let fullHeight = 0
let shrunk = false
const viewportHeight = () => window.visualViewport?.height ?? window.innerHeight
function onViewport(): void {
  const h = viewportHeight()
  if (document.activeElement !== box.value) {
    fullHeight = h
    shrunk = false
  } else if (h < fullHeight - 120) {
    shrunk = true
  } else if (shrunk && h > fullHeight - 40) {
    shrunk = false
    box.value?.blur()
  }
}
onMounted(() => {
  fullHeight = viewportHeight()
  ;(window.visualViewport ?? window).addEventListener('resize', onViewport)
})
onUnmounted(() => (window.visualViewport ?? window).removeEventListener('resize', onViewport))

function onKey(e: KeyboardEvent): void {
  if (e.shiftKey || e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  void send()
}
</script>

<template>
  <div class="bar">
    <Icon name="voice" :size="32" />
    <textarea
      ref="box"
      v-model="text"
      class="box"
      rows="1"
      @input="onInput"
      @focus="emit('typing', true)"
      @blur="emit('typing', false)"
      @keydown.enter="onKey"
    />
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
