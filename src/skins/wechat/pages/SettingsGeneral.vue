<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import type { AiSettings } from '../../../core/ai/chat'
import { aiErrorText } from '../../../core/ai/errorText'
import { useSettingsStore } from '../../../stores/settings'
import CellGroup from '../components/CellGroup.vue'
import Dialog from '../components/Dialog.vue'
import NavBar from '../components/NavBar.vue'
import Toast from '../components/Toast.vue'

/** 设置 → 通用 → 更多：AI 接口（地址、Key、模型、测试连接、连不上的原因） */
const settings = useSettingsStore()
const form = ref<AiSettings>({ ...settings.ai })
const busy = ref(false)
const toast = ref<{ icon: 'success' | 'fail'; text: string } | null>(null)
const message = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined

onMounted(async () => {
  await settings.load()
  form.value = { ...settings.ai }
})
onUnmounted(() => clearTimeout(toastTimer))

const changed = computed(
  () => form.value.baseUrl !== settings.ai.baseUrl || form.value.apiKey !== settings.ai.apiKey || form.value.model !== settings.ai.model,
)
const stopped = computed(() => (settings.error && settings.error.kind !== 'cancelled' ? aiErrorText(settings.error) : ''))

function showToast(icon: 'success' | 'fail', text: string): void {
  toast.value = { icon, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = null), 2000)
}

async function save(): Promise<void> {
  if (!changed.value) return
  await settings.save(form.value)
  form.value = { ...settings.ai }
  showToast('success', '已保存')
}

async function test(): Promise<void> {
  if (busy.value) return
  busy.value = true
  const result = await settings.test(form.value)
  busy.value = false
  if (result.ok) showToast('success', '连接成功')
  else message.value = aiErrorText(result.error)
}
</script>

<template>
  <div class="page">
    <NavBar title="更多" back>
      <template #right>
        <button class="save" type="button" :disabled="!changed" @click="save">保存</button>
      </template>
    </NavBar>
    <div class="scroll">
      <CellGroup>
        <label class="row">
          <span class="label">地址</span>
          <input v-model="form.baseUrl" class="input" type="url" placeholder="https://api.deepseek.com" autocomplete="off" spellcheck="false" />
        </label>
        <label class="row">
          <span class="label">Key</span>
          <input v-model="form.apiKey" class="input" type="password" placeholder="sk-..." autocomplete="off" spellcheck="false" />
        </label>
        <label class="row">
          <span class="label">模型</span>
          <input v-model="form.model" class="input" type="text" placeholder="deepseek-chat" autocomplete="off" spellcheck="false" />
        </label>
      </CellGroup>
      <CellGroup class="gap">
        <button class="test" type="button" @click="test">测试连接</button>
      </CellGroup>
      <div class="notes">
        <p v-if="stopped" class="error">连不上 AI：{{ stopped }}</p>
        <p>已用 {{ settings.usageTokens }} tokens</p>
      </div>
    </div>
    <Toast v-if="busy" icon="loading" />
    <Toast v-else-if="toast" :icon="toast.icon" :text="toast.text" />
    <Dialog v-if="message" :message="message" @close="message = ''" />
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
}
.save {
  min-width: 0 !important;
  height: 32px !important;
  padding: 0 12px !important;
  border-radius: 4px;
  background: var(--wx-green) !important;
  color: var(--wx-on-green) !important;
  font: inherit;
  font-size: 14px;
}
.save:disabled {
  opacity: 0.4;
}
.row {
  display: flex;
  align-items: center;
  height: 56px;
  padding: 0 16px;
  position: relative;
}
.row + .row::before {
  content: '';
  position: absolute;
  top: 0;
  left: 16px;
  right: 0;
  border-top: 0.5px solid var(--wx-line);
}
.label {
  flex: none;
  width: 72px;
  font-size: 17px;
}
.input {
  flex: 1;
  min-width: 0;
  height: 100%;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  font: inherit;
  font-size: 17px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.input::placeholder {
  color: var(--wx-text-3);
}
.gap {
  margin-top: 8px;
}
.test {
  display: block;
  width: 100%;
  height: 56px;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  font-size: 17px;
  color: var(--wx-link);
}
.notes {
  padding: 8px 16px;
  font-size: 14px;
  color: var(--wx-text-2);
}
.notes p {
  margin: 0 0 4px;
}
.notes .error {
  color: var(--wx-red);
}
</style>
