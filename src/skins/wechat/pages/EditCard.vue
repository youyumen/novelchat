<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { AiSettings } from '../../../core/ai/chat'
import { aiErrorText } from '../../../core/ai/errorText'
import { useSettingsStore } from '../../../stores/settings'
import { goBack } from '../goBack'
import Dialog from '../components/Dialog.vue'
import Icon from '../components/Icon.vue'
import Toast from '../components/Toast.vue'

/**
 * 卡片详情 → 点卡号 / 地址 / 模型：改这一项（计划 9），做法和改群名的页面一样（返回箭头、大标题、灰字说明、
 * 带 ⊗ 的输入框、底下绿色"完成"）。点完成先用改完的设置测一次连接，通了才保存、退回卡片详情；不通弹框写原因，留在这页。
 * 测的时候离开了页面，结果回来就不管了。这张卡不存在就回银行卡列表。
 */
type Field = 'key' | 'url' | 'model'
const FIELDS: Record<Field, { title: string; hint: string; prop: keyof AiSettings }> = {
  key: { title: '修改卡号', hint: '填这个平台的 API Key。点完成会先试一下能不能连上。', prop: 'apiKey' },
  url: { title: '修改地址', hint: '填接口地址，到 /v1 这一层就行，比如 https://api.moonshot.cn/v1。', prop: 'baseUrl' },
  model: { title: '修改模型', hint: '填平台文档里的模型名，比如 deepseek-flash。', prop: 'model' },
}

const route = useRoute()
const router = useRouter()
const settings = useSettingsStore()
const id = String(route.params.id)
const field = FIELDS[String(route.params.field) as Field] ?? FIELDS.url
const card = computed(() => settings.cards.find((c) => c.id === id))
const text = ref('')
const input = ref<HTMLInputElement | null>(null)
const busy = ref(false)
const message = ref('')
let alive = true
const canFinish = computed(() => !!card.value && !busy.value && text.value.trim() !== '' && text.value.trim() !== card.value[field.prop])

onMounted(async () => {
  await settings.load()
  if (!card.value) {
    void router.replace('/wallet/cards')
    return
  }
  text.value = card.value[field.prop]
  await nextTick()
  input.value?.focus()
})
onUnmounted(() => (alive = false))

async function finish(): Promise<void> {
  if (!canFinish.value || !card.value) return
  busy.value = true
  const next: AiSettings = { baseUrl: card.value.baseUrl, apiKey: card.value.apiKey, model: card.value.model, [field.prop]: text.value }
  const result = await settings.test(next)
  if (!alive) return
  if (!result.ok) {
    busy.value = false
    message.value = aiErrorText(result.error)
    return
  }
  await settings.update(id, next)
  busy.value = false
  goBack(router)
}
</script>

<template>
  <div class="page">
    <div class="top">
      <button class="close" type="button" @click="goBack(router)"><Icon name="back" :size="24" /></button>
    </div>
    <h1 class="title">{{ field.title }}</h1>
    <p class="hint">{{ field.hint }}</p>
    <div class="field">
      <input ref="input" v-model="text" class="input" type="text" autocomplete="off" spellcheck="false" @keydown.enter="finish" />
      <button v-if="text" type="button" class="clear" @click="text = ''"><Icon name="close" :size="12" /></button>
    </div>
    <div class="bottom">
      <button class="done" type="button" :disabled="!canFinish" @click="finish">完成</button>
    </div>
    <Toast v-if="busy" icon="loading" />
    <Dialog v-if="message" :message="message" @close="message = ''" />
  </div>
</template>

<style scoped>
.page {
  height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--wx-cell-bg);
}
.top {
  height: 44px;
  display: flex;
  align-items: center;
  padding-left: 8px;
}
.close {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  margin-left: -8px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--wx-text);
}
.title {
  margin: 32px 0 0;
  font-size: 22px;
  font-weight: 500;
  text-align: center;
}
.hint {
  margin: 12px 32px 0;
  font-size: 14px;
  color: var(--wx-text-2);
  text-align: center;
}
.field {
  display: flex;
  align-items: center;
  gap: 12px;
  margin: 40px 32px 0;
  padding: 12px 0;
  border-top: 0.5px solid var(--wx-line);
  border-bottom: 0.5px solid var(--wx-line);
}
.input {
  flex: 1;
  min-width: 0;
  height: 44px;
  padding: 0;
  border: 0;
  outline: none;
  background: none;
  font: inherit;
  font-size: 17px;
  color: var(--wx-text);
  caret-color: var(--wx-green);
}
.clear {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: var(--wx-text-2);
  color: var(--wx-cell-bg);
}
.bottom {
  margin-top: auto;
  padding-bottom: 48px;
  display: flex;
  justify-content: center;
}
.done {
  width: 184px;
  height: 40px;
  border: 0;
  border-radius: 4px;
  background: var(--wx-green);
  color: var(--wx-on-green);
  font: inherit;
  font-size: 17px;
  font-weight: 600;
}
.done:disabled {
  opacity: 0.4;
}
</style>
