<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { aiErrorText } from '../../../core/ai/errorText'
import { useSettingsStore } from '../../../stores/settings'
import CellGroup from '../components/CellGroup.vue'
import Dialog from '../components/Dialog.vue'
import NavBar from '../components/NavBar.vue'
import Toast from '../components/Toast.vue'

/**
 * 设置 → 通用 → 更多：测试连接（测正在用的那张卡）、连不上的原因、累计用量。
 * 地址、Key、模型都在 钱包 → 银行卡 里（计划 9），这里不再改。
 */
const settings = useSettingsStore()
const busy = ref(false)
const toast = ref<{ icon: 'success' | 'fail'; text: string } | null>(null)
const message = ref('')
let toastTimer: ReturnType<typeof setTimeout> | undefined

onMounted(() => void settings.load())
onUnmounted(() => clearTimeout(toastTimer))

const stopped = computed(() => (settings.error && settings.error.kind !== 'cancelled' ? aiErrorText(settings.error) : ''))

function showToast(icon: 'success' | 'fail', text: string): void {
  toast.value = { icon, text }
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => (toast.value = null), 2000)
}

async function test(): Promise<void> {
  if (busy.value) return
  busy.value = true
  const result = await settings.test(settings.ai)
  busy.value = false
  if (result.ok) showToast('success', '连接成功')
  else message.value = aiErrorText(result.error)
}
</script>

<template>
  <div class="page">
    <NavBar title="更多" back />
    <div class="scroll">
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
